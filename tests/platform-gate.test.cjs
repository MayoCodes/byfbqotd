const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),esbuild=require('esbuild');
const source=esbuild.buildSync({entryPoints:['assets/platform-gate.js'],bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text;
function load(navigator,document){const sandbox={module:{exports:{}},navigator,document};vm.runInNewContext(source,sandbox);return sandbox.module.exports;}
test('mobile device detection covers iOS, Android and iPad desktop mode without blocking desktop touchscreens',()=>{
 const {isMobilePlatform}=load();
 for(const device of [{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'},{userAgent:'Mozilla/5.0 (Linux; Android 15)'},{userAgent:'Mozilla/5.0 (iPad; CPU OS 18_0)'},{userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X)',maxTouchPoints:5},{userAgent:'',userAgentData:{mobile:true}}])assert.equal(isMobilePlatform(device),true);
 for(const device of [{userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X)',maxTouchPoints:0},{userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',maxTouchPoints:10},{userAgent:'Mozilla/5.0 (X11; Linux x86_64)'},{userAgent:'',userAgentData:{mobile:false}}])assert.equal(isMobilePlatform(device),false);
});
test('desktop gate leaves the page intact; the mobile gate presents the desktop notice without accessing account or test storage',()=>{
 const document={title:'Test',createElement:tag=>({tag}),documentElement:{classList:{add(){}}},head:{append(node){this.style=node;}},body:{replaceChildren(node){this.screen=node;}}};
 assert.equal(load({userAgent:'Desktop'},document).showMobileNotice(),false);assert.equal(document.body.screen,undefined);assert.equal(document.title,'Test');
 assert.equal(load({userAgent:'iPhone'},document).showMobileNotice(),true);assert.equal(document.head.style.href,'/assets/platform.css');assert.equal(document.body.className,'mobile-platform-page');assert.match(document.body.screen.innerHTML,/Mobile platform/);assert.match(document.body.screen.innerHTML,/coming soon/);assert.match(document.body.screen.innerHTML,/desktop or laptop/);
});
