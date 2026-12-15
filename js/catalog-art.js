/* Fixed category illustrations shared by both sides of the editor.
   Product text never enters the SVG markup. */
(() => {
  'use strict';
  const template = document.createElement('template');
  template.innerHTML = `
    <!-- Original category illustrations for listings awaiting a product photo. -->
    <svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="0" height="0" style="position:absolute">
      <defs>
        <path id="goods-star" d="M0 -17Q2 -2 12 0Q2 2 0 17Q-2 2 -12 0Q-2 -2 0 -17Z" fill="currentColor" stroke="none"/>
        <g id="goods-heart" stroke="#2a1c16" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.7">
          <g fill="#426858">
            <path d="M-41 17Q-75 22 -91 -12Q-52 -12 -41 17ZM41 17Q75 22 91 -12Q52 -12 41 17Z"/>
            <path d="M-26 36Q-56 54 -75 33Q-48 17 -26 36ZM26 36Q56 54 75 33Q48 17 26 36Z"/>
          </g>
          <path d="M-43 17L-78 -5M43 17L78 -5M-33 35L-62 35M33 35L62 35" fill="none" stroke-width="2.4"/>
          <path d="M0 64C-12 46 -62 15 -62 -22C-62 -54 -19 -65 0 -31C19 -65 62 -54 62 -22C62 15 12 46 0 64Z" fill="#b93d30"/>
          <path d="M-46 -21Q-41 -40 -25 -36M18 -27Q27 -39 39 -35" fill="none" stroke="#f2c58d" stroke-width="6"/>
          <path d="M-69 -3Q0 -26 69 -3L64 24Q0 4 -64 24Z" fill="#fff2cd"/>
          <text y="9" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="15" letter-spacing="1" fill="#291911" stroke="none">I LOVE YOU</text>
        </g>
        <g id="goods-rays" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M0 -64V-92M-11 -59L-19 -81M11 -59L19 -81M-23 -65L-30 -79M23 -65L30 -79"/>
        </g>
        <symbol id="goods-art" viewBox="0 0 320 238">
          <g transform="translate(160 123) rotate(-9) scale(1.16)">
            <use href="#goods-rays"/><use href="#goods-heart"/>
            <use href="#goods-star" x="-85" y="-42"/><use href="#goods-star" x="82" y="50"/>
            <use href="#goods-star" x="8" y="84" transform="scale(.74) translate(-96 12)"/>
          </g>
        </symbol>
        <symbol id="goods-apparel" viewBox="0 0 320 238">
          <g transform="rotate(-6 160 119)" stroke="#211915" stroke-linejoin="round">
            <path d="M127 29Q160 43 193 29L240 48L280 100L233 127L219 103L224 209Q160 220 96 209L101 103L87 127L40 100L80 48Z" fill="#302c29" stroke-width="4"/>
            <path d="M128 31Q160 79 192 31Q161 43 128 31" fill="#151515" stroke-width="4"/>
            <path d="M122 32Q160 91 198 32M80 52L100 101M239 52L220 101M50 94L91 118M270 94L229 118M97 201Q160 211 223 201" stroke="#968570" stroke-width="1.5" fill="none"/>
            <path d="M105 189L111 109L118 150M213 196L205 136L203 177M89 77L65 100L85 91M227 73L246 103L232 91" fill="#1a1716" stroke="none"/>
            <g transform="translate(160 118) scale(.51)" color="#ffe6ad"><use href="#goods-rays"/><use href="#goods-heart"/></g>
          </g>
        </symbol>
        <symbol id="goods-care" viewBox="0 0 320 238">
          <g transform="rotate(6 160 120)" stroke="#2b2019" stroke-width="4">
            <path d="M76 86L80 176C80 209 240 209 240 176L244 86Z" fill="#f6e2b6"/>
            <path d="M79 104C79 143 241 143 241 104L240 163C240 201 80 201 80 163Z" fill="#2c4a3a"/>
            <path d="M72 65V93C72 128 248 128 248 93V65" fill="#38302b"/>
            <ellipse cx="160" cy="65" rx="88" ry="29" fill="#4a4038"/>
            <ellipse cx="160" cy="65" rx="74" ry="20" fill="none" stroke="#b89c6d" stroke-width="2"/>
            <path d="M85 86v13M94 90v14M103 93v14M112 95v14M121 97v14M198 97v14M207 95v14M216 93v14M225 90v14M234 86v13" stroke="#83705d" stroke-width="2"/>
            <g transform="translate(160 154) scale(.43)"><use href="#goods-heart"/></g>
          </g>
          <use href="#goods-star" x="48" y="78"/><use href="#goods-star" x="271" y="163"/>
        </symbol>
        <symbol id="goods-gift" viewBox="0 0 320 238">
          <g transform="rotate(-10 160 119)">
            <rect x="46" y="51" width="228" height="142" rx="10" fill="#35281e" opacity=".25"/>
            <rect x="44" y="46" width="228" height="142" rx="10" fill="#442025" stroke="#311b1a" stroke-width="3"/>
            <path d="M65 55H251Q251 67 263 67V167Q251 167 251 179H65Q65 167 53 167V67Q65 67 65 55Z" stroke="#e7c386" stroke-width="1.5" fill="none"/>
            <g color="#f8d99f"><use href="#goods-star" x="88" y="112"/><use href="#goods-star" x="228" y="112"/></g>
            <g transform="translate(158 109) scale(.68)"><use href="#goods-heart"/></g>
            <text x="158" y="167" text-anchor="middle" font-size="12" letter-spacing="4" fill="#f8d99f" font-family="Georgia,serif">GIFT CARD</text>
          </g>
        </symbol>
        <symbol id="goods-other" viewBox="0 0 320 238">
          <g transform="translate(160 120)"><use href="#goods-heart"/></g>
        </symbol>
      </defs>
    </svg>
`;
  document.body.append(template.content);
  window.studioArtwork = function (category) {
    if(category==='service')category='art';
    const wrap = document.createElement('div');
    wrap.className = 'goods-art ' + category;
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 320 238');
    svg.setAttribute('aria-hidden','true');
    const use = document.createElementNS(svg.namespaceURI,'use');
    use.setAttribute('href','#goods-'+category);
    svg.append(use);
    wrap.append(svg);
    return wrap;
  };
})();
