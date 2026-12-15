import {initializeApp} from '@firebase/app';
import {initializeAuth,browserSessionPersistence,browserPopupRedirectResolver,connectAuthEmulator,
 signInWithEmailAndPassword,signInWithPopup,GoogleAuthProvider,signOut,sendPasswordResetEmail,sendEmailVerification,
 reauthenticateWithCredential,EmailAuthProvider,updatePassword} from '@firebase/auth';

const ready=(async()=>{
  const local=['127.0.0.1','localhost'].includes(location.hostname);
  if(STUDIO_DEMO&&!local)throw Error('This build is for local testing.');
  const config=STUDIO_DEMO?{apiKey:'demo-only',projectId:'demo-ily-studio',authDomain:'localhost'}:
    await fetch('/__/firebase/init.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Firebase Hosting setup incomplete.');return r.json();});
  if(!STUDIO_DEMO&&window.ILY_STAGING&&(config.projectId!=='ilytattoo-staging'||
    config.appId!=='1:1094853088435:web:7a5f32563c9b58241d0cc6'||config.authDomain!=='ilytattoo-staging.firebaseapp.com'))
    throw Error('This build requires the registered staging app.');
  const app=initializeApp(config);
  const auth=initializeAuth(app,{persistence:browserSessionPersistence,popupRedirectResolver:browserPopupRedirectResolver});
  if(STUDIO_DEMO)connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
  await auth.authStateReady();
  return auth;
})();
ready.catch(()=>{});
window.StudioSession={
  ready,
  async signIn(email,password,google=false){
    const auth=await ready;
    if(google)return signInWithPopup(auth,new GoogleAuthProvider());
    return signInWithEmailAndPassword(auth,email,password);
  },
  async token(){const auth=await ready;return auth.currentUser?.getIdToken();},
  async end(){await signOut(await ready);},
  async reset(email){await sendPasswordResetEmail(await ready,email);},
  async verifyEmail(email,password){
    const auth=await ready;
    const {user}=await signInWithEmailAndPassword(auth,email,password);
    try {
      if(user.emailVerified)return false;
      await sendEmailVerification(user);
      return true;
    } finally {await signOut(auth);}
  },
  async password(current,next){
    const u=(await ready).currentUser;
    if(!u||next.length<10)throw Error('Use a password with at least 10 characters.');
    await reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email,current));
    await updatePassword(u,next);
    await u.getIdToken(true);
  }
};
