import { NodeApiError, NodeConnectionTypes, NodeOperationError, UnexpectedError } from 'n8n-workflow';
import type { IDataObject, IExecuteFunctions, IHttpRequestOptions, INodeExecutionData, INodeType, INodeTypeDescription, JsonObject } from 'n8n-workflow';

export const origin = 'https://intesta.io';
const version = '2025-03-26';
const timeout = 15_000;
const object = (value: unknown): value is IDataObject => value !== null && typeof value === 'object' && !Array.isArray(value);
const entity = (value: string): string => {
  const clean = value.trim().toLowerCase();
  if (clean.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(clean))
    throw new UnexpectedError('Entity Domain must be a DNS hostname, such as intesta.io.');
  return clean;
};
const bounded = (value: string, label: string, max: number): string => {
  const clean = value.trim();
  if (!clean || clean.length > max) throw new UnexpectedError(label + ' must contain 1–' + max + ' characters.');
  return clean;
};

export function decodePassport(response: unknown): IDataObject {
  if (!object(response)) throw new UnexpectedError('Unexpected Intesta MCP response.');
  if (response.error) throw new UnexpectedError('Intesta returned a JSON-RPC error for Get Passport.');
  const result = response.result;
  if (!object(result) || result.isError === true) throw new UnexpectedError('Intesta could not return a published passport for this domain.');
  let value: unknown = result.structuredContent;
  if (value === undefined && Array.isArray(result.content) && result.content.length === 1) {
    const part: unknown = result.content[0];
    if (object(part) && part.type === 'text' && typeof part.text === 'string') {
      try { value = JSON.parse(part.text); } catch { value = undefined; }
    }
  }
  if (!object(value) || typeof value.passport_hash !== 'string' || !Array.isArray(value.facts) || !object(value.attestation))
    throw new UnexpectedError('Invalid Intesta MCP passport structure.');
  return value;
}

async function passport(ctx: IExecuteFunctions, domain: string): Promise<IDataObject> {
  const headers = { accept: 'application/json, text/event-stream', 'content-type': 'application/json', 'mcp-protocol-version': version };
  const rpc = (body: IDataObject, opts: Partial<IHttpRequestOptions> = {}) => ctx.helpers.httpRequest({
    url: origin + '/mcp', method: 'POST', headers, body, json: true, timeout, disableFollowRedirect: true, ...opts,
  });
  const init: unknown = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {
    protocolVersion: version, capabilities: {}, clientInfo: { name: 'n8n-nodes-intesta', version: '0.1.0' },
  } });
  if (!object(init) || !object(init.result) || typeof init.result.protocolVersion !== 'string' || init.result.protocolVersion !== version)
    throw new UnexpectedError('Could not establish an Intesta MCP protocol session.');
  await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, { json: false });
  const result: unknown = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_passport', arguments: { entity_domain: domain } } });
  return decodePassport(result);
}

export class Intesta implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Intesta',
    name: 'intesta',
    icon: { light: 'file:intesta-light.svg', dark: 'file:intesta.svg' },
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["operation"]}}',
    description: 'Read public business facts and evidence from Intesta',
    defaults: {name: 'Intesta'},
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    usableAsTool: true,
    properties: [
      {
        displayName: 'Operation', name: 'operation', type: 'options', default: 'search', noDataExpression: true,
        options: [
          {name:'Ask',value:'ask',description:'Ask for evidence-backed facts with an explicit refusal when needed',action:'Ask about a business'},
          {name:'Get Facts',value:'getFacts',description:'Read the published facts for a domain',action:'Get published facts'},
          {name:'Get Passport',value:'getPassport',description:'Read the published passport through the Intesta MCP tool',action:'Get a domain passport'},
          {name:'Search',value:'search',description:'Find published Intesta registry entries',action:'Search the public registry'},
        ],
      },
      {displayName:'Query',name:'query',type:'string',required:true,default:'',displayOptions:{show:{operation:['search']}},description:'Search term for the public Intesta registry'},
      {displayName:'Limit',name:'limit',type:'number',typeOptions:{minValue:1,maxValue:100,numberPrecision:0},default:50,displayOptions:{show:{operation:['search']}},description:'Max number of results to return'},
      {displayName:'Offset',name:'offset',type:'number',typeOptions:{minValue:0,numberPrecision:0},default:0,displayOptions:{show:{operation:['search']}},description:'Number of results to skip'},
      {displayName:'Entity Domain',name:'domain',type:'string',required:true,default:'',placeholder:'intesta.io',displayOptions:{show:{operation:['ask','getFacts','getPassport']}},description:'Public DNS hostname from the Intesta registry'},
      {displayName:'Question',name:'question',type:'string',required:true,default:'',displayOptions:{show:{operation:['ask']}},description:'Question to ask about the public business facts'},
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const out: INodeExecutionData[] = [];
    for (let item = 0; item < this.getInputData().length; item++) {
      try {
        const op = this.getNodeParameter('operation', item) as string;
        let result: unknown;
        if (op === 'search') {
          const q = bounded(this.getNodeParameter('query', item) as string, 'Query', 200);
          const limit = this.getNodeParameter('limit', item) as number;
          const offset = this.getNodeParameter('offset', item) as number;
          if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 || !Number.isSafeInteger(offset) || offset < 0)
            throw new UnexpectedError('Invalid search pagination.');
          result = await this.helpers.httpRequest({url:origin + '/api/v1/search',method:'GET',qs:{q,limit,offset},json:true,timeout,disableFollowRedirect:true});
        } else if (['getFacts','ask','getPassport'].includes(op)) {
          const host = entity(this.getNodeParameter('domain', item) as string);
          const base = origin + '/api/v1/entities/' + encodeURIComponent(host);
          if (op === 'getPassport') result = await passport(this, host);
          else if (op === 'getFacts') result = await this.helpers.httpRequest({url:base+'/facts',method:'GET',json:true,timeout,disableFollowRedirect:true});
          else {
            const question = bounded(this.getNodeParameter('question', item) as string, 'Question', 2000);
            result = await this.helpers.httpRequest({url:base+'/ask',method:'POST',body:{question,channel:'agent'},json:true,timeout,disableFollowRedirect:true});
          }
        } else throw new UnexpectedError('Unsupported Intesta operation.');
        if (!object(result)) throw new UnexpectedError('Intesta returned an unexpected response.');
        out.push({json: result, pairedItem:{item}});
      } catch (error) {
        if (!this.continueOnFail()) {
          if (error instanceof UnexpectedError) throw new NodeOperationError(this.getNode(), error, { itemIndex: item });
          throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: item });
        }
        out.push({json:{error:error instanceof Error ? error.message : 'Intesta request failed.'},pairedItem:{item}});
      }
    }
    return [out];
  }
}
