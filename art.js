"use strict";
// Original, self-contained vector assets. Data URLs keep the sample portable on file://.
const Artwork = (() => {
  const svg = (w, h, content) => "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${content}</svg>`);
  const path = (fill, d, extra = "") => `<path fill="${fill}" d="${d}" ${extra}/>`;
  const oval = (x,y,rx,ry,c) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
  const rect = (x,y,w,h,r,c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
  const gradient = (id, ...colors) => `<linearGradient id="${id}" x2="0" y2="1">${
    colors.map((c,i) => `<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join("")
  }</linearGradient>`;
  const repeat = (n, make) => Array.from({ length:n }, (_,i) => make(i)).join("");

  function landscape(night) {
    let seed = 87;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const int = n => Math.floor(rand()*n);
    const pick = (day, dusk) => night ? dusk : day;
    const sky = pick(["#766ea4","#dc8a96","#ffb16a","#ffdf84","#ff9f56"],
                     ["#101535","#283471","#4668ac","#8ba5e1","#ffa7ac"]);
    const water = pick(["#f9a169","#f17d58","#91546b","#473d61"],
                       ["#8683bf","#4972ae","#32477e","#1a2c54"]);
    const sun = pick("#fff6b1","#daf6ff");
    const dark = pick("#1a1a32","#0c1430");
    function tree(x,y,h,c) {
      let d = "M0 -101";
      for (let j=1; j<=12; j++) {
        const w = 1+j*.95+rand()*3;
        const v = -101+j*7.7;
        d += `L${w*.46} ${v-5} ${w} ${v+rand()*3} ${w*.35} ${v-1}`;
      }
      return `<g transform="translate(${x} ${y}) scale(${h/100})">
        ${path(c,"M-1.3 0L0 -101L1.3 0Z")}
        ${path(c,d+"L0 -12Z")}${path(c,d+"L0 -12Z",'transform="scale(-1 1)"')}</g>`;
    }
    function forest(color, top, floor, height, count) {
      const y = x => top(x) + 4*Math.cos(x/13) + 9*Math.sin(x/43);
      return path(color,`M0 ${floor} `+repeat(161,i=>`L${i*10} ${y(i*10)}`)+`V${floor}Z`) +
        repeat(count,()=>{const x=int(1601);return tree(x,y(x)+4,height*(.25+rand()*.8),color);});
    }
    const clouds = repeat(24, () => {
      const x=int(1770)-160, y=44+int(340), w=40+int(330);
      return path(pick("#ffce98","#e7bbdf"),
        `M${x} ${y} q${w*.2} -6 ${w*.31} -5 q${w*.09} -16 ${w*.24} -8 q${w*.15} -6 ${w*.23} 5 L${x+w} ${y-2} Z`,
        `opacity="${night?.16:.36}"`);
    });
    const stars = night ? repeat(200,()=>oval(int(1600),int(360),rand()*1.6,1.2,"#fff")) : "";
    const reflection = repeat(460,i=>{
      const y=int(223), w=5+int(83);
      const x= i%3 ? int(1600) : 1050+(rand()-.5)*(140+y)-w*.5;
      return rect(x,537+y,w,1+rand()*3,2,
        i%3 ? (i%2?"#feedd439":"#41376525") : sun+"ab");
    });
    const branches = [ [18,742,810],[75,718,562],[122,731,690],[201,720,448],
      [1460,715,461],[1530,723,688],[1595,795,923],[1350,714,340],[225,726,302] ];
    return svg(1600,900,`
      <defs>
        ${gradient("sky",...sky)} ${gradient("water",...water)}
        ${gradient("mount",pick("#885070","#283767"),pick("#ed7d67","#7775a5"))}
        ${gradient("field",pick("#dc7151","#6d5482"),pick("#773849","#3b355d"),dark)}
        <radialGradient id="glow"><stop stop-color="${sun}" stop-opacity=".65"/><stop offset="1" stop-color="${sun}" stop-opacity="0"/></radialGradient>
      </defs>
      ${rect(0,0,1600,560,0,"url(#sky)")}
      ${stars}${clouds}
      ${oval(1040,312,440,415,"url(#glow)")}${oval(1040,312,105,105,sun)}
      ${path(pick("#f89970","#6879b1"),"M0 366L210 195 354 337 572 294 639 360 784 280 804 289 834 272 984 390 1021 372 1086 413 1191 307 1326 377 1399 283 1600 395V544H0Z")}
      ${path("url(#mount)","M0 340L156 262 192 287 285 216 320 227 474 112 517 169 546 184 639 294 678 275 783 364 818 355 976 440 1060 419 1180 356 1222 319 1250 318 1382 184 1480 295 1600 204 V530H0Z")}
      ${path(pick("#ffae72","#8e98cf"),"M474 112L517 169 546 184 639 294 566 258 590 298 552 268 504 193 514 242 488 204 497 280 455 182 417 241 422 203 397 218Z M678 275L783 364 725 343 712 348 665 296Z M1382 184L1327 278 1340 271 1284 344 1300 293 1237 359 1250 318Z M285 216L314 224 293 242 269 266Z")}
      ${path(pick("#ffd797","#cdd8ff"),"M474 112L517 169 547 185 573 223 528 194 511 181 503 185 474 145 460 180 444 170 401 207 417 177Z M1382 184L1366 219 1342 235 1330 257 1328 240Z")}
      ${path(pick("#864860","#344278"),"M0 302L223 338 319 293 429 367 497 326 721 434 800 407 956 472 1122 434 1266 379 1330 391 1486 279 1600 340V544H0Z")}
      ${forest(pick("#713d59","#303864"), x=>511-165*Math.pow(Math.abs(x-959)/990,1.3),537,39,460)}
      ${rect(0,536,1600,245,0,"url(#water)")}${reflection}
      ${forest(pick("#44304e","#1c2852"), x=>556-214*Math.pow(Math.abs(x-924)/905,1.6),575,82,350)}
      ${path(pick("#f89f71","#9082a9"),"M0 576H1600L1180 581 1150 579 850 584 611 579 373 583Z")}
      ${path(dark,"M0 492L350 559 390 583 530 604 620 616 0 640ZM1600 462L1370 542 1167 590 1124 603 1600 639Z")}
      ${repeat(130,i=>{ const x=int(432); return tree(i%2?x:1600-x,611-x*.01,(548-x)*rand()*.42+20,dark); })}
      ${branches.map(t=>tree(...t,dark)).join("")}
      ${path(dark,"M0 622Q173 660 264 684L556 729H1065L1280 676 1327 673 1368 648 1600 601V900H0Z")}
      ${path("url(#field)","M0 734L355 708 653 714 840 697 1105 714 1390 690 1600 711V900H0Z")}
      ${path(pick("#ffa359","#9b7399"),"M85 737L367 703 610 711 837 692 1106 708 1392 683 1517 702 1389 693 1198 720 970 711 1138 733 832 705 477 727 551 719 340 716Z")}
      ${repeat(190,()=>{const x=int(1600),y=723+int(158);return oval(x,y,2+int(38),1+int(4),rand()>.4?"#22163242":"#fabe852b");})}
      ${path(dark,"M0 705L168 750 304 839 635 872 794 856 1069 879 1256 828 1420 749 1600 676V900H0Z")}
      ${repeat(460,()=>{
        const x=int(1600),y=900-179*Math.pow(Math.abs(x-800)/800,2)+int(60)-20;
        const h=5+rand()*42;
        return path(dark,`M${x} ${y}q-3 -20 ${int(55)-27} -${h}l-3 ${h+13}Z`) +
          (rand()>.8?oval(x,y-h,2+int(5),3+int(4),pick("#ffad53","#a69ff6")):"");
      })}
      ${night?"":`<g fill="none" stroke="#53354a" stroke-width="4" stroke-linecap="round">
        <path d="M763 170q12 -1 21 10q4 -12 20 -17M850 206q11 0 16 8q2 -7 14 -11M855 126q9 0 13 7q4 -7 14 -11"/></g>`}
    `);
  }
  const tire = x => [
    [44,"#251e31"],[32,"#483345"],[25,"#e5ab80"],[18,"#814439"],[12,"#ffdf9f"]
  ].map(([r,c])=>oval(x,265,r,r,c)).join("");
  const camper = svg(540,330,`
    <defs>${gradient("body","#ff9940","#f05322","#ae2f21")}${gradient("glass","#24273e","#58445c")}</defs>
    ${oval(269,304,269,21,"#18092285")}
    ${rect(36,200,475,68,20,"#321d2e")}
    ${rect(62,33,286,21,6,"#402637")}
    ${rect(84,13,128,30,12,"#ad4e29")}${rect(94,6,134,29,9,"#f9a546")}
    ${rect(232,0,92,42,7,"#334554")}${rect(239,3,78,8,3,"#527379")}
    ${[113,192,248,301].map(x=>rect(x,4,8,36,1,"#492636")).join("")}
    ${rect(54,38,309,8,3,"#ec9050")}
    ${path("#ffe6af","M24 192V89Q24 54 62 54H396Q432 55 444 85L497 162Q511 175 511 194Z")}
    ${rect(18,48,420,26,12,"#ffd585")}${rect(35,50,393,11,5,"#fff7d2")}
    ${path("#e89855","M390 75H438L503 168L484 171Z")}
    ${[42,143,245,346].map((x,i)=>`
      ${rect(x,86,i===3?78:90,71,10,"#ae6443")}
      ${rect(x+2,89,i===3?73:86,66,9,"url(#glass)")}
      ${path("#f1c08435",`M${x+42} 89h21l-43 65H${x+6}Z`)}
      ${i<3?path("#ffad56",`M${x+3} 94Q${x+10} 85 ${x+29} 90L${x+13} 129l13 25h-23Z M${x+87} 94Q${x+80} 85 ${x+63} 90l13 39l-13 25h24Z`):""}
      ${i<3?rect(x+43,87,4,70,0,"#f1b175"):""}`).join("")}
    ${path("#31344b","M425 85L438 87 484 155 462 155Z")}
    ${path("url(#body)","M23 169H506Q518 175 518 203V257L497 269H474A55 55 0 0 0 364 269H188A55 55 0 0 0 78 269H25Z")}
    ${rect(23,166,488,6,3,"#ffca64")}${rect(28,201,483,5,2,"#ffb952")}
    ${path("none","M138 78V208M239 78V254H342V78M342 254H366M437 168V213",'stroke="#8a3c33" stroke-width="2" opacity=".8"')}
    ${[251,352].map(x=>rect(x,182,25,6,3,"#ffdb90")).join("")}
    ${repeat(6,i=>rect(38,179+i*7,30,4,2,"#95342a"))}
    ${rect(11,232,66,25,8,"#f9c681")}${rect(467,232,66,25,8,"#f9c681")}
    ${rect(22,209,12,20,4,"#a82528")}${oval(503,202,13,19,"#ffaf43")}${oval(505,199,10,15,"#fff5c0")}
    ${path("#432936","M432 180l-6 -3 7 -35h9Z")}${rect(425,125,24,30,8,"#f3a958")}
    ${tire(133)}${tire(419)}
  `);
  const logs = `
    ${oval(110,192,104,17,"#1c0e2877")}
    ${[14,-14].map(a=>`<g transform="rotate(${a} 110 177)">
    ${rect(25,158,166,34,11,"#552639")}${rect(28,157,163,12,5,"#a94923")}
    ${oval(32,174,11,17,"#ea8a39")}${oval(32,174,6,11,"#893627")}
    ${oval(187,174,11,17,"#ed7634")}</g>`).join("")}
    `;
  const fire = svg(220,215,`${logs}
    ${path("#ff3d13","M108 173Q46 174 50 117Q71 135 64 80L88 102Q116 77 94 16Q151 57 139 104L168 72Q167 118 178 123Q174 174 108 173")}
    ${path("#ff9820","M112 175Q63 170 73 114L93 132Q89 116 115 69Q142 94 132 131L157 109Q172 162 112 175")}
    ${path("#fff698","M112 176Q81 170 95 141L107 150L120 115Q150 171 112 176")}
    ${oval(65,51,3,6,"#ffbf3d")}${oval(142,33,4,9,"#ff8c24")}${oval(161,14,2,5,"#ffe09a")}
  `);
  const tent = svg(420,252,`
    ${oval(211,225,209,21,"#100e2488")}
    ${path("#b2cc8b","M15 225L113 18 273 8 410 214 282 239Z")}
    ${path("#55817b","M15 225L113 18 246 197 256 236Z")}
    ${path("#295061","M43 222L114 27 211 231Z")}
    ${path("#f9b351","M59 222L114 72 188 229Z")}
    ${path("#ffdf81","M67 223L114 105 169 228Z")}
    ${path("#709988","M113 18L338 226 256 235Z")}
    ${path("#356368","M15 212L254 225 403 202 410 214 255 239 15 226Z")}
    ${path("none","M0 240L112 12 277 3 419 236M113 19L263 239",'stroke="#ffe498" stroke-width="4"')}
    ${path("#356368","M235 60L277 56 309 108 273 113Z")}
  `);
  const guitar = svg(224,326,`
    ${oval(109,309,87,12,"#170e2a66")}
    <g transform="rotate(24 110 164)">
      ${rect(92,2,36,57,8,"#693136")}${rect(99,35,22,169,4,"#402c37")}
      ${[12,27,42].map(y=>rect(83,y,53,6,3,"#f4bb76")).join("")}
      ${path("#873826","M110 155C54 135 59 180 60 203C56 228 20 234 33 280C49 336 172 336 187 280C198 229 154 230 163 189C178 156 133 147 110 155")}
      ${path("#ffc15d","M110 155C58 135 63 180 66 203C61 229 27 237 41 278C57 325 162 325 179 278C189 233 150 229 158 189C171 156 133 147 110 155")}
      ${oval(110,218,31,31,"#c9682e")}${oval(110,218,26,26,"#3a2131")}
      ${rect(98,42,24,144,1,"#56313a")}${rect(78,266,64,11,3,"#512835")}
      ${repeat(5,i=>rect(102+i*4,22,1,250,0,"#fff3bd"))}
    </g>`);
  const pack = svg(236,274,`
    ${oval(117,255,116,16,"#1c173274")}
    ${rect(83,4,72,44,22,"#482e39")}
    ${rect(1,114,234,123,26,"#315161")}${rect(26,21,182,242,50,"#db6c35")}
    ${rect(32,25,170,208,42,"#ed903c")}${rect(51,149,134,96,24,"#ac4932")}
    ${rect(55,148,125,82,18,"#ffaf48")}${rect(26,33,184,86,29,"#ffbb55")}
    ${[53,156].map(x=>rect(x,25,24,113,5,"#6e3e32")+rect(x-4,94,32,24,7,"#fcd07a")).join("")}
    ${rect(11,9,210,50,18,"#2f6c72")}${rect(16,12,197,21,9,"#639697")}
    ${[53,156].map(x=>rect(x,7,24,54,6,"#704331")).join("")}
    ${path("#b45432","M80 204L105 172 119 190 131 175 156 204Z")}
  `);
  return { camper, fire, logs: svg(220,215,logs), tent, guitar, pack, sunset: landscape(false), night: landscape(true) };
})();
