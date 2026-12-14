const { list, put, del } = require('@vercel/blob');
const known = new Set(require('../lib/favorite-video-ids.json'));
const PREFIX = 'd7-favorites/v1/';
async function readFavorites() {
  const { blobs } = await list({prefix:PREFIX,limit:1000});
  return blobs.map(b=>b.pathname.slice(PREFIX.length).replace(/\.json$/, '')).filter(id=>known.has(id)).sort();
}
module.exports = async function handler(req,res) {
  res.setHeader('Cache-Control','no-store, max-age=0');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(!['GET','POST'].includes(req.method)){res.setHeader('Allow','GET, POST');return res.status(405).json({error:'Método não permitido.'});}
  try {
    if(req.method==='GET')return res.status(200).json({ids:await readFavorites()});
    const origin=req.headers.origin;
    if(!origin || !['https://briefing-d7-pharma.vercel.app','https://'+req.headers.host].includes(origin))return res.status(403).json({error:'Origem não permitida.'});
    if(!(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'Envie JSON.'});
    if(Number(req.headers['content-length']||0)>8192)return res.status(413).json({error:'Solicitação muito grande.'});
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
    const actions=body?.actions;
    if(!Array.isArray(actions)||actions.length===0||actions.length>20||actions.some(a=>!a||!known.has(a.id)||typeof a.favorite!=='boolean'))return res.status(400).json({error:'Seleção inválida.'});
    // Independent markers avoid overwriting another person's changes to other videos.
    // Repeating the same action is safe; the last completed action wins for that video.
    for(const action of actions){
      const path=PREFIX+action.id+'.json';
      if(action.favorite)await put(path,JSON.stringify({id:action.id}),{access:'private',addRandomSuffix:false,allowOverwrite:true,contentType:'application/json'});
      else await del(path);
    }
    return res.status(200).json({ids:await readFavorites()});
  } catch(error) {
    console.error('favorites storage error:',error?.name||'Error');
    return res.status(503).json({error:'Não foi possível sincronizar os favoritos. Tente novamente.'});
  }
};