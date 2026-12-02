import os, html
F=[("giveameal","GiveAMeal","🍲","Crowdfund food support. Gifts become Kap Bucks for eligible food."),
("foodgive","FoodGive","🎁","List food you can spare. Claim what you need, free."),
("foodbarter","FoodBarter","🔄","Swap food with neighbours, no money needed."),
("freshfinds","FreshFinds","🥖","Surplus food at lower prices, before it goes to waste."),
("mealonme","MealOnMe","🍛","Sponsor a meal or claim one someone left for you."),
("rewards","Streaks & Rewards","🔥","Streaks, badges and Impact Points for showing up.")]
NAV=[("how-it-works","How it works"),("explore","Explore"),("about","About"),("trust-safety","Trust & safety")]
def cards(l): return ("cards",l)
def form(t,api,fields,btn): return ("form",t,api,fields,btn)
def empty(t,msg,cta=None): return ("empty",t,msg,cta)
S="select:"
P={}
P["how-it-works"]=("How KAPRIKA works","Four moves: ask, give, swap, save. Every one keeps food moving to people who need it.",[cards([("Ask for support","Post a GiveAMeal request. Others fund it and you get Kap Bucks for eligible food."),("Share what you have","List spare food on FoodGive, or sponsor a meal on MealOnMe."),("Swap and save","Trade on FoodBarter or grab a FreshFinds deal before it expires."),("Earn recognition","Every action builds streaks and Impact Points. Points are not money.")])])
P["about"]=("About KAPRIKA","We started with one idea: Share the Goodness.",[cards([("Who it's for","Everyone. Students, families, workers, retirees, vendors and restaurants."),("What we believe","Food access should not depend on pride, luck or postcode."),("What we are not","Not a delivery app and not a charity box. A community ecosystem for access, sharing and recovery.")])])
P["trust-safety"]=("Trust & safety","Rules that keep sharing safe for givers and receivers.",[cards([("Verified partners","Businesses are checked before they can list deals or accept Kap Bucks."),("Kap Bucks limits","Restricted credits for eligible food at participating partners. Not cash. Not withdrawable."),("Food safety","Do not list opened, expired or unlabelled food. Report anything that looks wrong."),("Reports and disputes","Flag a listing or user from any page. Moderators review each report.")]),form("Report a problem","support.report",[("Type","type",S+"Listing|User|Trade|Payment|Other"),("Link or ID","ref","text"),("What happened","details","textarea")],"Send report")])
P["explore"]=("Explore food","Browse every kind of listing in one place.",[cards([(n,d) for k,n,i,d in F[:5]]),empty("Live listings","Listings appear here once the backend is connected.","signup")])
P["giveameal"]=("GiveAMeal","Request food support or fund someone else's request.",[empty("Discover requests","No requests yet. Funding progress and fulfilment states show here.",None),form("Create a request","giveameal.createRequest",[("Title","title","text"),("Why you need support","story","textarea"),("Goal (Kap Bucks value)","goal","number"),("Eligible partner area","area","text")],"Post request"),form("Contribute","giveameal.contribute",[("Request ID","requestId","text"),("Amount","amount","number")],"Continue to payment"),cards([("Open","Collecting contributions."),("Funded","Goal reached. Kap Bucks issued."),("Fulfilled","Credits redeemed at a partner."),("Closed","Request ended or removed.")])]) 
P["foodgive"]=("FoodGive","Free food from people nearby.",[empty("Available food","No listings yet.",None),form("List food","foodgive.create",[("Food","title","text"),("Category","category",S+"Cooked meal|Produce|Bakery|Pantry|Drinks|Baby food"),("Quantity","qty","number"),("Photo","photo","file"),("Pickup area","area","text"),("Pickup window","window","text")],"Publish listing"),form("Claim food","foodgive.claim",[("Listing ID","listingId","text"),("Your name","name","text")],"Confirm claim"),cards([("Available","Open to claims."),("Claimed","Giver notified."),("Collected","Pickup confirmed by both."),("Expired","Window passed.")])]) 
P["foodbarter"]=("FoodBarter","Swap food, no money needed.",[empty("Offers and wanted items","No offers yet.",None),form("Post an offer","foodbarter.offer",[("I offer","offer","text"),("I want","want","text"),("Area","area","text")],"Post offer"),form("Propose a trade","foodbarter.propose",[("Offer ID","offerId","text"),("What you'll give","give","text"),("Message","note","textarea")],"Send proposal"),empty("Trade history","Accepted and confirmed trades appear here.",None)])
P["freshfinds"]=("FreshFinds","Surplus food at lower prices. Less waste, better deals.",[empty("Today's deals","No deals yet. Prices, quantities and collection windows show here.",None),form("List a deal (partners and individuals)","freshfinds.create",[("Item","title","text"),("Original price","orig","number"),("Deal price","price","number"),("Quantity","qty","number"),("Collect between","window","text")],"Publish deal"),form("Reserve","freshfinds.reserve",[("Deal ID","dealId","text"),("Quantity","qty","number")],"Reserve"),cards([("Live","Reservable now."),("Reserved","Held for a buyer."),("Collected","Handed over."),("Expired","Closed unsold.")])]) 
P["mealonme"]=("MealOnMe","Sponsor a meal. Someone eats because you did.",[empty("Available sponsored meals","No meals available yet.",None),form("Sponsor a meal","mealonme.sponsor",[("Partner or area","partner","text"),("Number of meals","count","number"),("Note (optional)","note","textarea")],"Continue to payment"),form("Claim a meal","mealonme.claim",[("Meal ID","mealId","text"),("Your name","name","text")],"Claim meal"),empty("Sponsorship history","Your sponsored meals appear here.",None)])
P["rewards"]=("Streaks & Rewards","Showing up counts. Impact Points recognise it. They are not Kap Bucks and cannot be spent.",[cards([("Streaks","Days in a row with a positive action."),("Milestones","First share, 10 meals, 30-day streak."),("Badges","Earned for giving, swapping and recovery."),("Impact Points","Recognition only. Never convertible to credit.")]),empty("Contribution history","Your activity shows here.",None)])
P["kapbucks"]=("Kap Bucks","Restricted food credits. Usable only for eligible food at participating partners. Not cash, no withdrawals.",[empty("Balance","Balance loads from the backend. Nothing is shown until it is connected.",None),form("Add Kap Bucks","kapbucks.add",[("Amount","amount","number")],"Continue to payment"),form("Give Kap Bucks","kapbucks.give",[("Recipient username","to","text"),("Amount","amount","number")],"Give"),form("Redeem","kapbucks.redeem",[("Partner","partner","text"),("Amount","amount","number")],"Generate redeem code"),cards([("Pending","Awaiting confirmation."),("Completed","Applied to balance."),("Failed","Not applied. Nothing charged."),("Reversed","Returned after a dispute.")])])
P["signin"]=("Sign in","Welcome back.",[form("Sign in","auth.signIn",[("Email","email","email"),("Password","password","password")],"Sign in")])
P["signup"]=("Create account","Free for everyone.",[form("Sign up","auth.signUp",[("Full name","name","text"),("Email","email","email"),("Password","password","password"),("I am joining as","role",S+"Member|Food partner")],"Create account")])
P["forgot-password"]=("Forgot password","We'll email a reset link.",[form("Reset","auth.forgot",[("Email","email","email")],"Send reset link")])
P["reset-password"]=("Reset password","Choose a new password.",[form("New password","auth.reset",[("New password","password","password")],"Save password")])
P["verify-email"]=("Verify email","Enter the code sent to your inbox.",[form("Email code","auth.verifyEmail",[("Code","code","text")],"Verify")])
P["verify-phone"]=("Verify phone","Enter the code sent by SMS.",[form("Phone","auth.verifyPhone",[("Phone number","phone","tel"),("Code","code","text")],"Verify")])
P["onboarding"]=("Welcome to KAPRIKA","Tell us how you'd like to take part.",[form("Your setup","profile.onboard",[("Neighbourhood","area","text"),("Interests","interests",S+"Get support|Share food|Swap|Find deals|Sponsor meals"),("Dietary notes","diet","text")],"Finish setup")])
P["dashboard"]=("Your dashboard","Everything you do on KAPRIKA, in one place.",[cards([("Kap Bucks","Balance loads after sign-in."),("Streak","Loads after sign-in."),("Impact Points","Loads after sign-in.")]),empty("My listings, requests and trades","Nothing yet. Start from Explore.","explore"),empty("Reservations and collections","Your history appears here.",None)])
P["profile"]=("Profile & settings","",[form("Profile","profile.update",[("Name","name","text"),("Bio","bio","textarea"),("Avatar","avatar","file")],"Save changes"),form("Notifications","profile.prefs",[("Email alerts","email",S+"On|Off"),("Phone alerts","sms",S+"On|Off")],"Save preferences")])
P["notifications"]=("Notifications","",[empty("All caught up","Claims, trades and reservation updates arrive here.",None)])
P["community"]=("Community","Feed, champions and invitations.",[empty("Feed","Community posts appear here.",None),empty("Leaderboard and champions","Rankings by Impact Points appear here.",None),form("Invite a friend","community.invite",[("Friend's email","email","email")],"Send invite"),form("Reviews","reviews.create",[("Who or what","target","text"),("Rating","rating",S+"5|4|3|2|1"),("Review","body","textarea")],"Post review"),cards([("Impact overview","Meals shared, food saved and people supported load here.")])])
P["partners"]=("Partners","Restaurants, bakeries and vendors.",[empty("Partner profiles","Verified partners appear here.",None),form("Apply as a partner","partners.apply",[("Business name","name","text"),("Registration number","reg","text"),("Address","address","text"),("Proof document","doc","file")],"Submit for verification")])
P["partner-dashboard"]=("Partner dashboard","Manage deals, redemptions and verification.",[cards([("Verification","Status loads after sign-in."),("Deals","Create and manage on FreshFinds."),("Redemptions","Kap Bucks redeemed at your venue.")]),form("Quick deal","freshfinds.create",[("Item","title","text"),("Price","price","number"),("Quantity","qty","number")],"Publish deal")])
P["admin"]=("Admin & moderation","Staff only. Requires an admin role.",[empty("Reports and disputes","Open reports appear here.",None),empty("Partner verification queue","Pending partners appear here.",None),empty("Users and listings","Search and moderate here.",None)])
P["support"]=("Support","Questions, disputes and help.",[form("Contact support","support.report",[("Topic","type",S+"Account|Kap Bucks|Dispute|Other"),("Message","details","textarea")],"Send message")])

def e(s): return html.escape(s)
def fld(l,n,t):
    if t.startswith("select:"): return f'<label>{l}<select name="{n}">{"".join(f"<option>{o}</option>" for o in t[7:].split("|"))}</select></label>'
    if t=="textarea": return f'<label>{l}<textarea name="{n}" rows="3"></textarea></label>'
    return f'<label>{l}<input name="{n}" type="{t}"></label>'
def header(cur):
    fl="".join(f'<a href="{k}.html">{i} {n}</a>' for k,n,i,d in F)
    nl="".join(f'<a href="{k}.html">{n}</a>' for k,n in NAV)
    return f'''<a class="skip" href="#main">Skip to content</a><header class="nav"><div class="nav-in"><button class="burger" aria-label="Menu" aria-expanded="false" data-burger>☰</button><nav class="nl" id="nl"><div class="dd"><button data-dd aria-expanded="false">Features ▾</button><div class="ddm">{fl}<a href="kapbucks.html">💳 Kap Bucks</a></div></div>{nl}</nav><a class="logo" href="index.html">kaprika</a><nav class="nr"><a href="dashboard.html">Dashboard</a><a href="signin.html">Sign in</a><a class="btn pill sm" href="signup.html">Join KAPRIKA</a></nav></div></header>'''
def footer():
    r1="".join(f'<a href="{k}.html">{n}</a>' for k,n in [("about","Our story"),("how-it-works","How it works"),("community","Community"),("partners","Partners"),("kapbucks","Kap Bucks"),("rewards","Rewards")])
    r2="".join(f'<a href="{k}.html">{n}</a>' for k,n in [("support","Support"),("trust-safety","Trust & safety"),("notifications","Notifications"),("admin","Admin")])
    soc="".join(f'<a class="soc" href="#" aria-label="{n}">{n[0]}</a>' for n in ["Instagram","Facebook","LinkedIn","X"])
    return f'''<footer class="foot"><div class="curve"></div><h2>Turn spare into shared with KAPRIKA</h2><a class="btn light pill" href="signup.html">Join the community</a><hr><div class="fl">{r1}</div><div class="fl">{r2}</div><p class="small">Every share keeps food out of the bin.</p><div class="socs">{soc}</div><div class="fl legal"><a href="trust-safety.html">Terms</a><a href="trust-safety.html">Privacy</a><a href="trust-safety.html">Cookies</a><a href="support.html">Contact</a></div><p class="small">KAPRIKA © 2026 · Kap Bucks are restricted food credits, not cash.</p></footer>'''
def shell(title,body,cls=""):
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(title)} | KAPRIKA</title><meta name="description" content="KAPRIKA: Share the Goodness."><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Bowlby+One&family=DM+Sans:wght@400;500;700&display=swap" rel="stylesheet"><link rel="stylesheet" href="css/style.css"></head><body class="{cls}">{header(title)}<main id="main">{body}</main>{footer()}<div class="toast" role="status" aria-live="polite" id="toast"></div><script type="module" src="js/main.js"></script></body></html>'''
def render(slug):
    t,lead,secs=P[slug]; labels=[];panels=[]
    for s in secs:
        if s[0]=="cards": lab="Overview";b='<div class="grid">'+"".join(f'<article class="card"><h3>{e(a)}</h3><p>{e(b)}</p></article>' for a,b in s[1])+'</div>'
        elif s[0]=="form": lab=s[1];b=f'<form class="form" data-api="{s[2]}" novalidate><h3>{e(s[1])}</h3>{"".join(fld(*f) for f in s[3])}<button class="btn pill" type="submit">{s[4]}</button><p class="note">Not connected to a backend yet. Submitting shows a notice only.</p></form>'
        else:
            lab=s[1];c=f'<a class="btn ghost pill sm" href="{s[3]}.html">Get started</a>' if s[3] else ""
            b=f'<div class="empty"><h3>{e(s[1])}</h3><p>{e(s[2])}</p>{c}</div>'
        labels.append(lab);panels.append(b)
    if len(panels)>1:
        tabs='<div class="tabs" role="tablist">'+"".join(f'<button role="tab" aria-selected="{str(i==0).lower()}" data-tab="{i}">{e(l)}</button>' for i,l in enumerate(labels))+'</div>'
        body=tabs+"".join(f'<section class="panel" role="tabpanel" data-panel="{i}"{"" if i==0 else " hidden"}>{p}</section>' for i,p in enumerate(panels))
    else: body="".join(panels)
    auth="auth" if slug in("signin","signup","forgot-password","reset-password","verify-email","verify-phone","onboarding") else ""
    extra=""
    if slug=="signin": extra='<p class="center"><a href="forgot-password.html">Forgot password?</a> · <a href="signup.html">Create account</a></p>'
    return shell(t,f'<section class="pagehead"><div class="wrap"><h1>{e(t)}</h1><p>{e(lead)}</p></div></section><div class="wrap pad">{body}{extra}</div>',auth)
def landing():
    mq="".join(f'<span>{w}</span><i></i>' for w in ["SHARE THE GOODNESS","FOOD FOR EVERYONE","LESS WASTE","MADE WITH LOVE","SWAP · GIVE · SAVE","KAP BUCKS"]*2)
    tiles=[("🥘","t1"),("🧺","t2"),("🥐","t3")]
    th="".join(f'<div class="tile {c}"><span>{i}</span></div>' for i,c in tiles)
    fg="".join(f'<a class="card feat" href="{k}.html"><b>{i}</b><h3>{n}</h3><p>{d}</p></a>' for k,n,i,d in F)
    body=f'''<section class="hero wrap"><span class="badge">Community food platform</span><h1 class="h-big">Where good food finds its people</h1><a class="btn dark pill" href="signup.html">Join KAPRIKA</a></section>
<div class="tiles">{th}</div>
<section class="shout wrap"><p class="kick">Food for everyone, not just students</p><h2>SHARE<br>THE <em>GOODNESS.</em></h2><p class="sub">Ask for help, share what you have, swap, save and sponsor. Every meal reaches someone who needs it.</p><div class="row"><a class="btn orange pill" href="explore.html">Explore food</a><a class="btn ghost pill" href="partners.html">Become a partner</a></div></section>
<div class="marq" aria-hidden="true"><div class="track">{mq}{mq}</div></div>
<section class="steps"><div class="wrap two"><div class="lime-box"><div class="phone"><b>Set your first request</b><div class="fake"></div><div class="tip">People like you usually ask for a week of meals</div></div></div><div><h2 class="h2">Sharing on KAPRIKA is simple, safe and local</h2><ol class="ol"><li><h3>Pick what you need</h3><p>Ask for food, list spare food or browse deals.</p></li><li><h3>Connect with your community</h3><p>Claim, swap or fund. Everything is visible and trackable.</p></li><li><h3>Collect and celebrate</h3><p>Confirm pickup, leave a review and grow your streak.</p></li></ol></div></div></section>
<section class="wrap pad"><h2 class="h2">Six ways to share the goodness</h2><div class="grid g3">{fg}</div></section>
<section class="kb wrap"><div><h2 class="h2">Kap Bucks: credit made for food</h2><p>Gifts become restricted credits for eligible food at participating partners. Not cash, never withdrawable. Impact Points are separate and only recognise your effort.</p><a class="btn pill" href="kapbucks.html">See Kap Bucks</a></div></section>'''
    return shell("Share the Goodness",body,"home")

# ---------- v2: closer to reference, calmer, full flow ----------
P["request"]=("Request details","What a single GiveAMeal request shows once data is connected.",[cards([("The story","Who is asking, why, and what the food is for."),("Funding progress","Amount raised against the goal, number of contributors, days left."),("Fulfilment","Open, funded, fulfilled or closed, with partner redemption updates.")]),form("Contribute to this request","giveameal.contribute",[("Amount","amount","number"),("Message (optional)","note","textarea")],"Continue to payment"),form("Report this request","support.report",[("Reason","type",S+"Misleading|Duplicate|Unsafe|Other"),("Details","details","textarea")],"Send report")])
P["listing"]=("Listing details","A single FoodGive, FreshFinds or FoodBarter listing.",[cards([("Photos and description","Food, quantity, allergens and condition."),("Pickup","Area, collection window and giver's notes. Exact address is shared only after a claim."),("Giver","Profile, reviews and verification status.")]),form("Claim or reserve","foodgive.claim",[("Quantity","qty","number"),("Your name","name","text")],"Confirm claim")])
P["partner-profile"]=("Partner profile","A verified restaurant, bakery or vendor.",[cards([("About","Business story, address and opening hours."),("Verification","Registration checked by KAPRIKA staff."),("Kap Bucks accepted","Eligible food items at this partner."),("Ratings","Reviews from collections and redemptions.")]),empty("Current deals","Active FreshFinds deals from this partner appear here.","freshfinds")])
P["explore"]=("Explore food","Browse every kind of listing in one place.",[cards([(n,d) for k,n,i,d in F[:5]]),empty("Live listings","Listings appear here once the backend is connected.","signup")])
NEXT={"signup":("verify-email","Next: verify your email"),"verify-email":("verify-phone","Next: verify your phone"),"verify-phone":("onboarding","Next: set up your profile"),"onboarding":("dashboard","Finish: open your dashboard"),"signin":("dashboard","Preview your dashboard"),"forgot-password":("reset-password","Preview: reset password"),"reset-password":("signin","Back to sign in")}
STEPS=["signup","verify-email","verify-phone","onboarding"]
LBL={"signup":"Create account","verify-email":"Verify email","verify-phone":"Verify phone","onboarding":"Set up profile"}
def dd(label,items): return f'<div class="dd"><button data-dd aria-expanded="false">{label} <small>▾</small></button><div class="ddm">'+"".join(f'<a href="{h}.html">{n}</a>' for h,n in items)+'</div></div>'
def header(cur):
    sh=dd("Donate",[("giveameal","GiveAMeal"),("mealonme","MealOnMe"),("kapbucks","Kap Bucks")])
    fr=dd("Share",[("foodgive","FoodGive"),("foodbarter","FoodBarter"),("freshfinds","FreshFinds"),("rewards","Streaks & Rewards")])
    ab=dd("About",[("about","About KAPRIKA"),("how-it-works","How it works"),("trust-safety","Trust & safety"),("community","Community"),("partners","Partners")])
    mob='<div class="mob"><a href="about.html">About</a><a href="how-it-works.html">How it works</a><a href="signin.html">Sign in</a></div>'
    return f'<a class="skip" href="#main">Skip to content</a><header class="nav"><div class="nav-in"><button class="burger" aria-label="Menu" aria-expanded="false" data-burger>☰</button><nav class="nl" id="nl"><form class="srch" action="explore.html" role="search"><label class="vh" for="q">Search</label><input id="q" name="q" placeholder="Search"></form>{sh}{fr}{mob}</nav><a class="logo" href="index.html">kaprika</a><nav class="nr">{ab}<a href="signin.html">Sign in</a><a class="btn pill sm" href="signup.html">Start with KAPRIKA</a></nav></div></header>'
def render(slug):
    t,lead,secs=P[slug]; labels=[];panels=[]
    for s in secs:
        if s[0]=="cards": lab="Overview";b='<div class="grid">'+"".join(f'<article class="card"><h3>{e(a)}</h3><p>{e(b)}</p></article>' for a,b in s[1])+'</div>'
        elif s[0]=="form": lab=s[1];b=f'<form class="form" data-api="{s[2]}" novalidate><h3>{e(s[1])}</h3>{"".join(fld(*f) for f in s[3])}<button class="btn pill" type="submit">{s[4]}</button><p class="note">Backend not connected yet. Submitting shows a notice only.</p></form>'
        else:
            lab=s[1];c=f'<a class="btn ghost pill sm" href="{s[3]}.html">Get started</a>' if s[3] else ""
            b=f'<div class="empty"><h3>{e(s[1])}</h3><p>{e(s[2])}</p>{c}</div>'
        labels.append(lab);panels.append(b)
    if len(panels)>1:
        tabs='<div class="tabs" role="tablist">'+"".join(f'<button role="tab" aria-selected="{str(i==0).lower()}" data-tab="{i}">{e(l)}</button>' for i,l in enumerate(labels))+'</div>'
        body=tabs+"".join(f'<section class="panel" role="tabpanel" data-panel="{i}"{"" if i==0 else " hidden"}>{p}</section>' for i,p in enumerate(panels))
    else: body="".join(panels)
    auth="auth" if slug in NEXT or slug=="onboarding" else ""
    pre=""
    if slug in STEPS: pre='<ol class="stp">'+"".join(f'<li{" class=on" if x==slug else ""}>{LBL[x]}</li>' for x in STEPS)+'</ol>'
    ex=""
    if slug=="signin": ex='<p class="center"><a href="forgot-password.html">Forgot password?</a> · <a href="signup.html">Create account</a></p>'
    if slug in NEXT: n,l=NEXT[slug]; ex+=f'<p class="center"><a class="btn ghost pill sm" href="{n}.html">{l}</a></p><p class="note center">Preview navigation. Real sign-in happens once Supabase is connected.</p>'
    if slug=="explore": pre='<div class="chips">'+"".join(f'<a href="{k}.html">{n}</a>' for k,n,i,d in F)+'<a href="request.html">Sample request</a><a href="listing.html">Sample listing</a><a href="partner-profile.html">Sample partner</a></div>'
    return shell(t,f'<section class="pagehead"><div class="wrap"><h1>{e(t)}</h1><p>{e(lead)}</p></div></section><div class="wrap pad">{pre}{body}{ex}</div>',auth)
def landing():
    mq="".join(f'<span>{w}</span><i></i>' for w in ["SHARE THE GOODNESS","FOOD FOR EVERYONE","LESS WASTE","MADE WITH LOVE","GIVE · SWAP · SAVE","KAP BUCKS"]*2)
    sl="".join(f'<a class="slide" href="{k}.html"><div class="ph p{j%3}"></div><span class="chip">{n}</span><h3>{d}</h3></a>' for j,(k,n,i,d) in enumerate(F))
    body=f'''<section class="hero wrap"><span class="badge">#1 community food platform</span><h1 class="h-big">Where good food finds its people</h1><a class="btn dark pill" href="signup.html">Start with KAPRIKA</a></section>
<div class="cards3"><div class="pc a"><div class="ph p0"></div></div><div class="pc b"><div class="ph p1"></div></div><div class="pc c"><div class="ph p2"></div></div></div>
<section class="shout wrap"><p class="kick">Food for everyone, not just students</p><h2>SHARE<br><em>THE GOODNESS.</em></h2><p class="sub">Ask for support, share what you have, swap, save and sponsor. Every meal reaches someone who needs it.</p><div class="row"><a class="btn orange pill" href="explore.html">Explore food</a><a class="btn ghost pill" href="partners.html">Become a partner</a></div></section>
<div class="marq" aria-hidden="true"><div class="track">{mq}{mq}</div></div>
<section class="steps"><div class="wrap two"><div class="lime-box"><div class="phone"><b>Set your starting goal</b><div class="fake">$</div><div class="tip">Requests like yours usually ask for a week of meals</div></div></div><div><h2 class="h2">Sharing on KAPRIKA is simple, safe and trusted</h2><ol class="ol"><li><h3>Use our tools to get started</h3><p>Guided prompts help you ask, list or offer food.</p></li><li><h3>Reach your community by sharing</h3><p>Share your link and gain momentum nearby.</p></li><li><h3>Securely receive food</h3><p>Collect from a verified giver or redeem Kap Bucks at a partner.</p></li></ol></div></div></section>
<section class="disc wrap"><h2 class="h2">Discover ways to share that match what you care about</h2><div class="rail" id="rail">{sl}</div><div class="ctl"><span class="cnt" id="cnt">1/6</span><div><button class="arw" id="prev" aria-label="Previous">←</button><button class="arw" id="next" aria-label="Next">→</button></div></div></section>
<section class="kb wrap"><div><h2 class="h2">Kap Bucks: credit made for food</h2><p>Gifts become restricted credits for eligible food at participating partners. Not cash, never withdrawable. Impact Points are separate and only recognise your effort.</p><a class="btn pill" href="kapbucks.html">See Kap Bucks</a></div></section>'''
    return shell("Share the Goodness",body,"home")
_sh=shell
def shell(t,b,c=""): return _sh(t,b,c).replace("family=DM+Sans:wght@400;500;700","family=Figtree:wght@400;500;600;800")
open("css/style.css","w").write(open("css.tpl").read()+open("css2.tpl").read())
for s in P: open(f"{s}.html","w").write(render(s))
open("index.html","w").write(landing())
print(len(P)+1,"pages")
