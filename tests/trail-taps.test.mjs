import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('same-position presses cannot consume the next action, but an edited answer can be submitted immediately',()=>{
 const source=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
 const handlers={};let now=0;
 const context=vm.createContext({
  document:{addEventListener:(event,fn)=>{handlers[event]=fn;}},
  performance:{now:()=>now},ui:{view:'review'},setTimeout:()=>{}
 });
 vm.runInContext(source.slice(source.indexOf('let tapOrigin='),source.indexOf('let ui=')),context);
 function press(x=180,y=550){
  let blocked=false;
  const event={clientX:x,clientY:y,detail:1,target:{closest:()=>false},preventDefault(){blocked=true;},stopImmediatePropagation(){}};
  handlers.pointerdown(event);if(!blocked)handlers.click(event);return !blocked;
 }
 assert.ok(press());vm.runInContext('tapGuard=tapOrigin',context);
 for(let i=0;i<4;i++){now+=140;assert.equal(press(178,542),false);}
 now+=100;assert.ok(press(70,550));assert.equal(press(),false);
 handlers.input({target:{matches:()=>true}});
 assert.ok(press());
 vm.runInContext('tapGuard=tapOrigin',context);
 now+=420;assert.ok(press());
});
