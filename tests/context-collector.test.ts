import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectContext,type ContextClient} from '../src/context-collector.ts';
import {contextActionInput} from '../src/action-input.ts';
import {verifyContextReceipt} from '../src/contextodian.ts';
const req={project:'ENG',versionId:'100',pageId:'200',requirementPageId:'201',expectedRequirementVersion:'1',expectedDecisionVersion:'2',verificationKey:'ENG-1'};
const res=(data:unknown,code=200)=>({ok:code===200,status:code,json:async()=>data});
const state=(key:string)=>({statusCategory:{key}});
const now=()=>new Date('2026-12-22T00:00:00Z');
function client(link='open',rev=1):ContextClient {
 return {version:async()=>res({id:'100',projectId:1,name:'2.4'}),project:async()=>res({id:'1',key:'ENG'}),
 search:async()=>res({isLast:true,issues:[{key:'ENG-1',fields:{summary:'Engineering verification',updated:'2026-12-21T00:00:00Z',status:state('done'),issuelinks:[{type:{inward:'is blocked by'},inwardIssue:{key:'OTHER-7',fields:{status:state('done')}}}]}}]}),
 issue:async(key,kind)=>kind==='status'?res({key,fields:{status:state(link==='open'?'indeterminate':'done')}}):res({key,fields:{status:state('done'),fixVersions:[{id:'100'}],updated:'2026-12-21T00:00:00Z'}}),
 page:async id=>res({id,status:'current',title:id==='200'?'Decision':'Requirement',body:{storage:{value:'private body'}},version:{number:id==='200'?2:rev,createdAt:id==='200'?'2026-12-20T00:00:00Z':'2026-12-19T00:00:00Z'}})};
}
test('direct linked status overrides stale embedded status',async()=>{const c=client();const r=await collectContext(req,c,now);assert.equal(r.result.decision,'HOLD');assert.equal(r.result.blocked[0].key,'OTHER-7');});
test('re-read resolved link yields ready and receipt excludes page bodies',async()=>{const r=await collectContext(req,client('done'),now);assert.equal(r.result.decision,'REVIEW_READY');assert.equal((await verifyContextReceipt(r)).valid,true);assert.equal(JSON.stringify(r).includes('private body'),false);});
test('cross-project denied remains unknown',async()=>{const c=client('done');const original=c.issue;c.issue=(key,kind)=>kind==='status'?Promise.resolve(res({},403)):original(key,kind);const r=await collectContext(req,c,now);assert.equal(r.result.decision,'HOLD');assert.equal(r.result.blocked[0].status,'unknown');});
test('requirement revision change holds despite Done',async()=>assert.equal((await collectContext(req,client('done',2),now)).result.decision,'HOLD'));
test('missing page version timestamp holds',async()=>{const c=client('done');c.page=async id=>res({id,status:'current',title:'Decision',body:{storage:{value:'body'}},version:{number:2}});assert.equal((await collectContext(req,c,now)).result.decision,'HOLD');});
test('verification inaccessible holds',async()=>{const c=client('done');const original=c.issue;c.issue=(key,kind)=>kind==='verification'?Promise.resolve(res({},403)):original(key,kind);assert.equal((await collectContext(req,c,now)).result.decision,'HOLD');});
test('mismatched version ID fails before search',async()=>{const c=client();c.version=async()=>res({id:'999',projectId:1,name:'bad'});await assert.rejects(collectContext(req,c,now));});
test('context action ignores platform-supplied identity and validates all fields',()=>{assert.deepEqual(contextActionInput({...req,accountId:'other'}),req);assert.throws(()=>contextActionInput({...req,verificationKey:'OTHER-1 OR 1=1'}));});
