/* v2 overrides: calmer, closer to reference */
:root{--font:"Figtree",system-ui,sans-serif;--r:16px}
body{font-weight:500}.vh{position:absolute;left:-999px}
.nav-in{grid-template-columns:1fr auto 1fr}.nl,.nr{font-size:13px;gap:20px}.nav{background:#fff;backdrop-filter:none}
.srch input{border:0;background:none;padding:0;width:70px;font:500 13px var(--font)}.srch input:focus{outline:none}.dd small{font-size:9px}.mob{display:none}
.logo{font:800 24px var(--font);letter-spacing:-.05em;color:#02a95c}
.btn.sm{border:1px solid var(--ink);padding:8px 16px;font-weight:600}.btn{font-weight:600}
.hero{padding:56px 20px 36px}.badge{background:var(--lime);font-weight:800;font-size:11px;border-radius:4px;padding:3px 8px}
.h-big{font:800 clamp(2.6rem,6.5vw,4.4rem)/1.02 var(--font);letter-spacing:-.045em;max-width:10em}
.cards3{display:flex;justify-content:center;gap:18px;overflow:hidden;padding:0 4px}
.pc{flex:0 0 min(31vw,380px);aspect-ratio:1/1.05;overflow:hidden}.pc .ph{height:100%}
.pc.a{border-radius:0 90px 0 70px;transform:none;margin-left:-40px}.pc.b{border-radius:60px 60px 100px 40px;margin-top:-10px}.pc.c{border-radius:90px 0 70px 0;margin-right:-40px}
.ph{background:linear-gradient(150deg,var(--green),#3f8a62)}.p1{background:linear-gradient(150deg,var(--orange),#f6a15c)}.p2{background:linear-gradient(150deg,#a5d65a,var(--lime))}.p0{background:linear-gradient(150deg,var(--green-d),#3f8a62)}
.shout{padding:56px 20px 48px}.kick{font:800 11px var(--font);letter-spacing:.3em;text-transform:uppercase}
.shout h2{font:400 clamp(3rem,11vw,7.6rem)/.98 var(--font-d);text-shadow:none;color:var(--ink);letter-spacing:-.01em}.shout em{color:var(--orange);text-shadow:none}
.sub{font-size:17px;font-weight:500}
.marq{background:var(--lime);border:0;padding:18px 0}.track span{font-size:clamp(1.5rem,4vw,2.4rem)}
.steps{background:var(--grey);border-radius:48px 48px 0 0}.lime-box{border-radius:0}
.h2{font-weight:800;letter-spacing:-.04em}
.ol li{border-top:1px solid #0002}
.disc{padding:64px 20px}.rail{display:flex;gap:18px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding-bottom:6px}.rail::-webkit-scrollbar{display:none}
.slide{flex:0 0 min(300px,78vw);scroll-snap-align:start;text-decoration:none;position:relative}.slide .ph{aspect-ratio:4/3;border-radius:14px}.slide h3{font-size:16px;margin:12px 0 0;font-weight:600}.chip{position:absolute;left:10px;top:10px;background:#fffd;border-radius:6px;font-size:11px;font-weight:800;padding:3px 8px}
.ctl{display:flex;justify-content:space-between;align-items:center;margin-top:24px}.cnt{background:var(--grey);border-radius:99px;padding:10px 22px;font-weight:800;font-size:18px}.arw{width:52px;height:52px;border-radius:50%;border:1px solid #0003;background:#fff;font-size:20px;cursor:pointer;margin-left:8px}.arw:hover{background:var(--lime)}
.card{border-radius:var(--r)}.feat{border:1px solid #0002}
.pagehead{background:var(--grey);border-bottom:0;padding:56px 0 40px}.pagehead h1{font:800 clamp(2rem,5vw,3.4rem)/1.05 var(--font);letter-spacing:-.045em;color:var(--ink)}.pagehead p{color:var(--mute)}
.tabs button{border:1px solid #0003;font-weight:600}.tabs [aria-selected=true]{background:var(--green);border-color:var(--green)}
.form{background:#fff;border:1px solid #0002}label{font-weight:600}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:24px}.chips a{border:1px solid #0003;border-radius:99px;padding:7px 16px;text-decoration:none;font-size:14px;font-weight:600}.chips a:hover{background:var(--lime)}
.stp{display:flex;gap:6px;list-style:none;padding:0;margin:0 auto 28px;max-width:520px;font-size:12px;font-weight:600;color:var(--mute)}.stp li{flex:1;border-top:3px solid #0002;padding-top:8px}.stp .on{border-color:var(--green);color:var(--ink)}
.foot{background:var(--green-d)}.foot h2{font-weight:800}
@media(max-width:860px){.mob{display:flex;flex-direction:column;gap:12px;width:100%;border-top:1px solid #0002;padding-top:12px}.pc{flex-basis:40vw}.pc.a{margin-left:-60px}.pc.c{margin-right:-60px}.nl .dd{width:100%}}
