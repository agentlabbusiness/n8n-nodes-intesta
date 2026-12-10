import { NodeApiError, NodeConnectionTypes, NodeOperationError, UnexpectedError } from 'n8n-workflow';
import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeType, INodeTypeDescription, JsonObject } from 'n8n-workflow';

export const origin = 'https://intesta.io';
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
          {name:'Get Passport Descriptor',value:'getPassportDescriptor',description:'Read published passport metadata including a signature when present, without fact rows',action:'Get passport metadata'},
          {name:'Search',value:'search',description:'Find published Intesta registry entries',action:'Search the public registry'},
        ],
      },
      {displayName:'Query',name:'query',type:'string',required:true,default:'',displayOptions:{show:{operation:['search']}},description:'Search term for the public Intesta registry'},
      {displayName:'Limit',name:'limit',type:'number',typeOptions:{minValue:1,maxValue:100,numberPrecision:0},default:50,displayOptions:{show:{operation:['search']}},description:'Max number of results to return'},
      {displayName:'Offset',name:'offset',type:'number',typeOptions:{minValue:0,numberPrecision:0},default:0,displayOptions:{show:{operation:['search']}},description:'Number of results to skip'},
      {displayName:'Entity Domain',name:'domain',type:'string',required:true,default:'',placeholder:'intesta.io',displayOptions:{show:{operation:['ask','getFacts','getPassportDescriptor']}},description:'Public DNS hostname from the Intesta registry'},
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
        } else if (['getFacts','ask','getPassportDescriptor'].includes(op)) {
          const host = entity(this.getNodeParameter('domain', item) as string);
          const base = origin + '/api/v1/entities/' + encodeURIComponent(host);
          if (op === 'getPassportDescriptor') {
            result = await this.helpers.httpRequest({url:origin+'/.well-known/intesta/'+encodeURIComponent(host),method:'GET',json:true,timeout,disableFollowRedirect:true});
            if (!object(result) || result.domain !== host || typeof result.passport_hash !== 'string' || !object(result.attestation))
              throw new UnexpectedError('Invalid Intesta passport descriptor.');
          } else if (op === 'getFacts') result = await this.helpers.httpRequest({url:base+'/facts',method:'GET',json:true,timeout,disableFollowRedirect:true});
          else {
            const question = bounded(this.getNodeParameter('question', item) as string, 'Question', 2000);
            result = await this.helpers.httpRequest({url:base+'/ask',method:'POST',body:{question,channel:'agent'},json:true,timeout,disableFollowRedirect:true});
          }
        } else if (op === 'getPassport') {
          throw new UnexpectedError('Get Passport moved to the built-in n8n MCP Client. Use the migration workflow linked in the Intesta node README.');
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
