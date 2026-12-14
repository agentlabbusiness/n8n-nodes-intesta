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
          {name:'Get Passport',value:'getPassport',description:'Read the published passport with facts, attestation and signature when present',action:'Get the full public passport'},
          {name:'Search',value:'search',description:'Find published Intesta registry entries',action:'Search the public registry'},
        ],
      },
      {displayName:'Query',name:'query',type:'string',required:true,default:'',displayOptions:{show:{operation:['search']}},description:'Search term for the public Intesta registry'},
      {
        displayName:'Additional Options',name:'additionalOptions',type:'collection',
        placeholder:'Add Option',default:{},displayOptions:{show:{operation:['search']}},
        options:[
          {displayName:'Limit',name:'limit',type:'number',typeOptions:{minValue:1,maxValue:100,numberPrecision:0},default:50,description:'Max number of results to return'},
          {displayName:'Offset',name:'offset',type:'number',typeOptions:{minValue:0,numberPrecision:0},default:0,description:'Number of results to skip'},
        ],
      },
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
          const options = this.getNodeParameter('additionalOptions', item, {}) as JsonObject;
          // Existing workflows can still carry flat pagination values and expressions.
          const limit = options?.limit ?? this.getNodeParameter('limit', item, 50);
          const offset = options?.offset ?? this.getNodeParameter('offset', item, 0);
          if (typeof limit !== 'number' || typeof offset !== 'number' || !Number.isSafeInteger(limit) || limit < 1 || limit > 100 || !Number.isSafeInteger(offset) || offset < 0)
            throw new UnexpectedError('Invalid search pagination.');
          result = await this.helpers.httpRequest({url:origin + '/api/v1/search',method:'GET',qs:{q,limit,offset},json:true,timeout,disableFollowRedirect:true});
        } else if (['getFacts','ask','getPassport'].includes(op)) {
          const host = entity(this.getNodeParameter('domain', item) as string);
          const base = origin + '/api/v1/entities/' + encodeURIComponent(host);
          if (op === 'getPassport') {
            result = await this.helpers.httpRequest({url:base+'/passport',method:'GET',json:true,timeout,disableFollowRedirect:true});
            if (!object(result) || result.entity !== host || !Array.isArray(result.facts) || result.count !== result.facts.length || typeof result.passport_hash !== 'string' || !object(result.attestation))
              throw new UnexpectedError('Invalid Intesta public passport.');
          } else if (op === 'getFacts') result = await this.helpers.httpRequest({url:base+'/facts',method:'GET',json:true,timeout,disableFollowRedirect:true});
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
