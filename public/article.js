const copy=document.querySelector('#article-copy');
copy?.addEventListener('click',async()=>{
 const status=document.querySelector('#copy-status');
 try{
  const url=new URL(location.href);url.hash='';
  await navigator.clipboard.writeText(url.href);
  status.textContent='Link copied';
 }catch{
  status.textContent='Copy the page address from your browser to share.';
 }
});
