/* Sample editing controls only. This preview never requests staff credentials. */
(()=>{
  const owner={role:'owner',name:'Owner preview',email:'preview',galleries:{},canApproveCare:true};
  window.ILYAuth={ready:Promise.resolve(owner),user:()=>owner,isOwner:()=>true,
    isOffline:()=>true,artistSlug:()=>null,galleries:()=>({}),ownGalleries:()=>[],
    canEditGallery:()=>true,onNeedsSignIn:()=>{},backend:window.StudioWalkthrough};
})();
