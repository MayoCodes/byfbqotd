export const ONBOARDING_KEY='friprep:onboarding:v1';
export function safeDestination(value,fallback='/dashboard'){
 try{const url=new URL(value,location.origin);return url.origin===location.origin&&!/^\/onboarding(?:\.html)?$/.test(url.pathname)?url.pathname+url.search+url.hash:fallback;}catch{return fallback;}
}
export function onboardingDone(){try{if(localStorage.getItem(ONBOARDING_KEY)==='complete')return true;}catch{}try{return sessionStorage.getItem(ONBOARDING_KEY)==='complete';}catch{return false;}}
export function completeOnboarding(){try{localStorage.setItem(ONBOARDING_KEY,'complete');}catch{}try{sessionStorage.setItem(ONBOARDING_KEY,'complete');}catch{}const next=safeDestination(new URLSearchParams(location.search).get('next')||'/sign-in','/sign-in');const path=new URL(next,location.origin).pathname;if(['/sign-in','/signin','/login'].includes(path)){location.replace(next);return;}location.replace('/sign-in?'+new URLSearchParams({next}));}
export function enterOnboarding(){if(onboardingDone())return false;const next=safeDestination(location.pathname+location.search+location.hash);location.replace('/onboarding?'+new URLSearchParams({next}));return true;}
