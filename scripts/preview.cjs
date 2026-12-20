const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../public');
const port=Number(process.env.PORT||4180);
http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const endpoints={'/api/turn':'turn','/api/daily':'daily','/api/billing':'billing','/api/stripe-webhook':'stripe-webhook','/api/content':'content'};
  if(['/question-bank.json','/practice-test-questions.json'].includes(url.pathname)){url.searchParams.set('dataset',url.pathname==='/question-bank.json'?'bank':'practice');url.pathname='/api/content';req.url=url.pathname+url.search;}
  if(endpoints[url.pathname]){
    res.status=code=>{res.statusCode=code;return res;};res.json=value=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
    if(url.pathname==='/api/billing'&&req.method==='POST'){let body='';for await(const chunk of req){body+=chunk;if(body.length>16384)return res.status(413).json({error:'Request too large.'});}try{req.body=body?JSON.parse(body):{};}catch{return res.status(400).json({error:'Invalid JSON.'});}}
    const {default:handler}=await import('../api/'+endpoints[url.pathname]+'.js');return handler(req,res);
  }
  const requested=url.pathname==='/'?'index.html':url.pathname==='/question-bank'?'question-bank.html':url.pathname==='/tests'?'tests.html':url.pathname==='/dashboard'?'dashboard.html':url.pathname==='/daily-challenge'?'daily-challenge.html':url.pathname==='/assignment'?'assignment.html':url.pathname==='/call'?'call.html':['/onboarding','/sign-in','/signin','/login','/choose-access','/billing'].includes(url.pathname)?url.pathname.slice(1)+'.html':url.pathname.replace(/^\//,'');
  const file=path.resolve(root,requested);
  if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end('Forbidden');}
  try{const body=fs.readFileSync(file);const type={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'}[path.extname(file)]||'application/octet-stream';res.writeHead(200,{'Content-Type':type+(type==='image/png'?'':'; charset=utf-8'),'Cache-Control':'no-store'});res.end(body);}catch{res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log(`Friprep preview: http://127.0.0.1:${port}`));
