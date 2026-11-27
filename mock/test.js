const {CITIES,runCity}=require('./sim.js');
const f=(v)=>v.toFixed(2);
for(const c of CITIES){
  const base=runCity(c,{boundary:false,penny:false},1);
  const s0=base[0], b=base[20];
  console.log(`\n${c.name}: start homes ${s0.homes} land ${s0.land} budget ${f(s0.budget)} | none: homes ${b.homes} land ${b.land} bud ${f(b.budget)} pr ${f(b.pressure)}`);
  for(const [k,cards] of [['boundary',{boundary:true,penny:false}],['penny',{boundary:false,penny:true}]]){
    for(const resp of [0.6,1,1.4]){
      const r=runCity(c,cards,resp), e=r[20];
      const b2=runCity(c,{boundary:false,penny:false},resp)[20];
      console.log(`  ${k} resp ${resp}: homes ${((e.homes/b2.homes-1)*100).toFixed(0)}% land ${((e.land/b2.land-1)*100).toFixed(0)}% bud ${f(e.budget-b2.budget)} pr ${f(e.pressure-b2.pressure)}`);
    }
    if(k=='penny') console.log('   ', runCity(c,cards,1).flatMap(s=>s.events.map(e=>s.year+': '+e)).join(' | '));
  }
}
