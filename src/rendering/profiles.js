export const profiles={
 low:{maxHeight:720,maxDpr:1,bloom:false,grid:128,clouds:72,particles:220},
 high:{maxHeight:1080,maxDpr:1.5,bloom:true,grid:192,clouds:144,particles:420},
 ultra:{maxHeight:1440,maxDpr:2,bloom:true,grid:256,clouds:216,particles:750}
};
export function initialProfile(){return matchMedia('(pointer:coarse)').matches?'low':'high'}
