import {readFile,stat} from 'node:fs/promises';
import {verifyContextReceipt as verifyReceipt} from '../src/contextodian.ts';
const file=process.argv[2];
if(!file){console.error('Usage: npm run verify -- receipt.json');process.exit(2);}
try{if((await stat(file)).size>1_000_000)throw new Error('File too large');const result=await verifyReceipt(JSON.parse(await readFile(file,'utf8')));console.log(JSON.stringify(result,null,2));process.exitCode=result.valid?0:1;}catch{console.error('Invalid or unreadable receipt');process.exitCode=1;}
