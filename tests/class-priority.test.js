import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePrinterQueue, queueView, estimatedQueueWait } from '../shared/printer-queue.js';

test('class priority reorders waiting people stably without interrupting the current print or changing the total wait',()=>{
  const rows=[['Job ID','Name','Status','Est. Time','Purpose'],['a','Current person','Serving','10 min','Personal'],['b','First general','Up Next','5 min','Personal'],['c','First class','Queued','15 min','Class'],['d','Second general','Queued','5 min','Personal'],['e','Second class','Queued','20 min','Class'],['f','Done','Completed','2 min','Class']];
  const mapping={readyValue:'Serving',servingValue:'Serving',waitingValues:['Queued','Up Next'],wait:'Est. Time',priority:'Purpose',priorityValue:'Class'};
  const jobs=parsePrinterQueue(rows,mapping),view=queueView(jobs);
  assert.equal(view.current.person,'Current person');
  assert.deepEqual(view.waiting.map(person=>person.person),['First class','Second class','First general','Second general']);
  assert.equal(view.next.person,'First class');
  assert.equal(estimatedQueueWait(jobs).text,'55 minutes');
  const unprioritized=queueView(parsePrinterQueue(rows,{...mapping,priority:''}));
  assert.equal(unprioritized.waiting[0].person,'First general');
  assert.equal(unprioritized.current.person,'Current person');
});

test('multiple orders still group once, any class order gives priority, and a configured class column must exist',()=>{
  const rows=[['Job ID','Name','Status','Purpose'],['1','General','Queued','Personal'],['2','Grouped','Queued','Personal'],['3','Grouped','Queued','CLASS']];
  const mapping={priority:'Purpose',priorityValue:'Class'};
  const view=queueView(parsePrinterQueue(rows,mapping));
  assert.equal(view.waiting.length,2);assert.equal(view.waiting[0].person,'Grouped');assert.equal(view.waiting[0].orders.length,2);
  assert.throws(()=>parsePrinterQueue(rows,{...mapping,priority:'Missing class column'}),/Missing class column/);
});
