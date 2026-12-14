/* ECO · función Lambda detrás de una Function URL. Usa el SDK de AWS que ya trae el runtime de Node.js */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import { makeApi, ConflictError } from './core.mjs';
import { makeVerifier } from './jwt.mjs';

const TABLE = process.env.TABLE;
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });

const db = {
  async get(pk, sk) {
    const r = await doc.send(new GetCommand({ TableName: TABLE, Key: { pk, sk }, ConsistentRead: true }));
    return r.Item || null;
  },
  /* expect: undefined = sin condición · null = no tiene que existir · número = la versión guardada tiene que ser esa */
  async put(item, expect) {
    const p = { TableName: TABLE, Item: item };
    if (expect === null) p.ConditionExpression = 'attribute_not_exists(pk)';
    else if (typeof expect === 'number') { p.ConditionExpression = 'v = :v'; p.ExpressionAttributeValues = { ':v': expect }; }
    try { await doc.send(new PutCommand(p)); } catch (e) { if (e.name === 'ConditionalCheckFailedException') throw new ConflictError(); throw e; }
  },
  /* partidas de más nueva a más vieja, con sk menor que `below` */
  async query(pk, { below, limit }) {
    const r = await doc.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: 'pk = :pk AND sk BETWEEN :lo AND :hi', ExpressionAttributeValues: { ':pk': pk, ':lo': 'M#', ':hi': below }, ScanIndexForward: false, Limit: limit + 1 }));
    return (r.Items || []).filter((x) => x.sk < below).slice(0, limit);
  },
  async deleteAll(pk) {
    let start;
    do {
      const r = await doc.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: 'pk = :pk', ExpressionAttributeValues: { ':pk': pk }, ProjectionExpression: 'pk, sk', ExclusiveStartKey: start }));
      const keys = r.Items || [];
      for (let i = 0; i < keys.length; i += 25) {
        let req = { [TABLE]: keys.slice(i, i + 25).map((k) => ({ DeleteRequest: { Key: { pk: k.pk, sk: k.sk } } })) };
        for (let tries = 0; req && Object.keys(req).length && tries < 8; tries++) {
          const w = await doc.send(new BatchWriteCommand({ RequestItems: req }));
          req = w.UnprocessedItems;
          if (req && Object.keys(req).length) await new Promise((res) => setTimeout(res, 200 * (tries + 1)));
        }
      }
      start = r.LastEvaluatedKey;
    } while (start);
  },
};

const api = makeApi({ db, verify: makeVerifier({ region: process.env.AWS_REGION, poolId: process.env.USER_POOL_ID, clientId: process.env.CLIENT_ID }) });

export const handler = async (event) => {
  const h = event.requestContext && event.requestContext.http;
  const body = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body) : '';
  const headers = {}; for (const [k, v] of Object.entries(event.headers || {})) headers[k.toLowerCase()] = v;
  const res = await api({ method: h ? h.method : 'GET', path: (event.rawPath || '/').replace(/\/+$/, '') || '/', headers, query: event.queryStringParameters || {}, body });
  return { statusCode: res.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(res.body) };
};
