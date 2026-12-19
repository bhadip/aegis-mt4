const fs=require('fs'), path=require('path');
const DATA_DIR=path.join(__dirname,'data');
const USERS_FILE=path.join(DATA_DIR,'users.json');
const SESSIONS_FILE=path.join(DATA_DIR,'sessions.json');
const ADMIN_EMAIL=process.env.AEGIS_ADMIN_EMAIL||'';
let users={users:[]};
let sessions={};
function load(){ try{ users=JSON.parse(fs.readFileSync(USERS_FILE,'utf8')); }catch(e){ users={users:[]}; }
  try{ sessions=JSON.parse(fs.readFileSync(SESSIONS_FILE,'utf8')); }catch(e){ sessions={}; }
  if(ADMIN_EMAIL && !users.users.find(u=>u.email===ADMIN_EMAIL)){
    users.users.push({email:ADMIN_EMAIL,role:'admin',status:'active',created_at:new Date().toISOString(),last_login:null});
    save();
  }
}
function save(){ try{ fs.writeFileSync(USERS_FILE,JSON.stringify(users,null,2)); }catch(e){} }
function saveSessions(){ try{ fs.writeFileSync(SESSIONS_FILE,JSON.stringify(sessions)); }catch(e){} }
load();
function findUser(email){ return users.users.find(u=>u.email===email && u.status==='active'); }
function cfEmail(req){ return (req.headers['cf-access-authenticated-user-email']||'').toLowerCase(); }
function isLocal(req){ const ip=req.ip||req.connection.remoteAddress||''; return ip.includes('127.0.0.1')||ip.includes('::1')||ip.includes('localhost'); }
function parseCookies(req){ const c={}; (req.headers.cookie||'').split(';').forEach(p=>{const i=p.indexOf('=');if(i>0)c[p.slice(0,i).trim()]=p.slice(i+1).trim();}); return c; }
function createSession(email){ const id=Math.random().toString(36).slice(2)+Date.now().toString(36); sessions[id]={email,role:(findUser(email)||{}).role||'fund_manager',created:Date.now(),expires:Date.now()+8*3600*1000}; saveSessions(); return id; }
function getSession(req){ const c=parseCookies(req); const id=c.aegis_session; if(!id||!sessions[id]) return null; if(sessions[id].expires<Date.now()){ delete sessions[id]; saveSessions(); return null; } return sessions[id]; }
function destroySession(req){ const c=parseCookies(req); if(c.aegis_session){ delete sessions[c.aegis_session]; saveSessions(); } }
function setCookie(res,id){ res.setHeader('Set-Cookie','aegis_session='+id+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=28800'); }
function clearCookie(res){ res.setHeader('Set-Cookie','aegis_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'); }
function loginPage(){ return `<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Aegis MT4 — Sign in</title><style>body{margin:0;background:#0f1722;color:#e5e7eb;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh}.card{background:#1a2433;border:1px solid #2a3a4a;border-radius:12px;padding:32px;width:340px;text-align:center}h1{font-size:20px;margin:0 0 4px}.sub{color:#9ca3af;font-size:13px;margin-bottom:24px}.btn{display:inline-flex;align-items:center;gap:8px;background:#fff;color:#3c4043;border:none;border-radius:6px;padding:10px 18px;font-size:14px;cursor:pointer;text-decoration:none}img{width:18px}p.msg{color:#f87171;font-size:13px;margin-top:16px}</style></head><body><div class=card><h1>Aegis MT4</h1><div class=sub>Sign in to continue</div><a class=btn href="/cdn-cgi/access/login/aegis-mt4"><img src="https://www.gstatic.com/images/branding/product/1x/googleg_32dp.png" alt="G">Sign in with Google</a><p class=msg id=m></p></div></body></html>`; }
function notAuthPage(email){ return `<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Not authorized</title><style>body{margin:0;background:#0f1722;color:#e5e7eb;font-family:system-ui;display:flex;align-items:center;justify-content:center;min-height:100vh}.card{background:#1a2433;border:1px solid #2a3a4a;border-radius:12px;padding:32px;width:360px;text-align:center}h1{font-size:18px}.sub{color:#9ca3af;font-size:13px}a{color:#60a5fa}</style></head><body><div class=card><h1>Account not authorized</h1><p class=sub>${email||'this email'} is not in the allowed user list.</p><p class=sub>Contact an administrator to be added.</p><a href="/cdn-cgi/access/logout">Sign out</a></div></body></html>`; }
function middleware(req,res,next){
  if(isLocal(req)) return next();
  if(req.path.startsWith('/cdn-cgi')||req.path.startsWith('/api/auth/')) return next();
  const sess=getSession(req);
  if(sess) return next();
  const email=cfEmail(req);
  if(email){ const u=findUser(email); if(u){ u.last_login=new Date().toISOString(); save(); const id=createSession(email); setCookie(res,id); return next(); } return res.status(403).send(notAuthPage(email)); }
  return res.status(401).send(loginPage());
}
function routes(app){
  app.get('/api/auth/me',(req,res)=>{ const s=getSession(req); res.json({email:s?s.email:(cfEmail(req)||null),role:s?s.role:null,admin:s?s.role==='admin':false}); });
  app.post('/api/auth/logout',(req,res)=>{ destroySession(req); clearCookie(res); res.json({ok:true}); });
  app.get('/api/auth/verify-session',(req,res)=>{ const s=getSession(req); res.json({valid:!!s,email:s?s.email:null,role:s?s.role:null}); });
  app.get('/api/users',(req,res)=>{ const s=getSession(req); if(!s||s.role!=='admin') return res.status(403).json({error:'admin only'}); res.json(users.users); });
  app.post('/api/users',(req,res)=>{ const s=getSession(req); if(!s||s.role!=='admin') return res.status(403).json({error:'admin only'}); const {email,role}=req.body; if(!email) return res.json({ok:false,msg:'email required'}); if(users.users.find(u=>u.email===email)) return res.json({ok:false,msg:'exists'}); users.users.push({email:email.toLowerCase(),role:role||'fund_manager',status:'active',created_at:new Date().toISOString(),last_login:null}); save(); res.json({ok:true}); });
  app.put('/api/users/:email',(req,res)=>{ const s=getSession(req); if(!s||s.role!=='admin') return res.status(403).json({error:'admin only'}); const u=users.users.find(x=>x.email===req.params.email); if(!u) return res.json({ok:false,msg:'not found'}); if(req.body.role)u.role=req.body.role; if(req.body.status)u.status=req.body.status; save(); res.json({ok:true}); });
  app.delete('/api/users/:email',(req,res)=>{ const s=getSession(req); if(!s||s.role!=='admin') return res.status(403).json({error:'admin only'}); if(req.params.email===ADMIN_EMAIL) return res.json({ok:false,msg:'cannot remove bootstrap admin'}); users.users=users.users.filter(x=>x.email!==req.params.email); save(); res.json({ok:true}); });
}
module.exports={middleware,routes,cfEmail,getSession,isLocal,findUser,createSession,destroySession,setCookie,clearCookie,loginPage,notAuthPage};
