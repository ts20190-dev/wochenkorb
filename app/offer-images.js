const retailers={
  Aldi:['s7g10.scene7.com','prd.an-pcm.com','dm.emea.cms.aldi.cx','aldi-assets.publitas.com'],
  Lidl:['www.lidl.de','assets.lidl.de','imgproxy.leaflets.schwarz','assets.leaflets.schwarz'],
  Edeka:['offer-images.api.edeka','www.edeka.de','cdn.edeka.de']
};

export function offerImageURL(store,source) {
  if(typeof source!=='string') return '';
  try {
    const url=new URL(source);
    if(url.protocol!=='https:'||url.username||url.password||!retailers[store]?.includes(url.hostname)) return '';
    if(url.hostname==='s7g10.scene7.com') url.searchParams.set('wid','240');
    if(url.hostname==='offer-images.api.edeka') url.searchParams.set('imwidth','240');
    return url.href;
  } catch { return ''; }
}
