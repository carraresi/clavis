import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop, Line, ClipPath } from 'react-native-svg'
import type { Asset } from './navigation'

export function Coin ({ asset, size = 40 }: { asset: Asset, size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 44 44" accessible={false}>
    <Circle cx="22" cy="22" r="22" fill={asset === 'BTC' ? '#e88221' : asset === 'USDT' ? '#14836a' : '#f0d591'} />
    {asset === 'BTC' ? <G rotation="14" origin="22,22" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round">
      <Path d="M14 13h9c8 0 8 8 1 8h-6m0 0h6c9 0 9 10 0 10H14m3-18v18m3-22v4m5-4v4m-5 18v4m5-4v4"/>
    </G> : asset === 'USDT' ? <G fill="none" stroke="#fff" strokeWidth="2.7" strokeLinecap="round">
      <Path d="M28 15c-10-6-18 4-6 7s5 13-7 7M22 9v26"/>
    </G> : <G fill="none" stroke="#73521e" strokeWidth="1.8" strokeLinejoin="round">
      <Path d="M8 26l12-12h11l5 8-12 9H12zM8 26l13-1 10-11m-10 11 3 6"/>
    </G>}
  </Svg>
}

export type SymbolName = 'back' | 'send' | 'receive' | 'lock' | 'wallet' | 'shield' | 'arrow' | 'key' | 'check' | 'hide' | 'show'
const paths = {
  back: 'M20 12H4m7-7-7 7 7 7',
  send: 'M5 19 19 5M6 5h13v13',
  receive: 'M19 5 5 19M5 6v13h13',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  wallet: 'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h15V8m0 4h-5v4h5',
  shield: 'M12 2c2 2 5 3 8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5c3 0 6-1 8-3Zm-4 9 3 3 5-5',
  arrow: 'M4 12h16M13 5l7 7-7 7',
  key: 'M13 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 12l9 9m-4-4 3-3m-6 0 2-2',
  check: 'M4 12l5 5L20 6',
  hide: 'M3 3l18 18M6 6c-2 2-3 3-4 6 3 5 7 7 10 7a9 9 0 0 0 5-2M9 5a10 10 0 0 1 3 0c4 0 8 3 10 7l-2 3',
  show: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
}
export function Icon ({ name, color, size=22 }: { name: SymbolName, color: string, size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" accessible={false}>
    <Path d={paths[name]} />
  </Svg>
}

// Vector artwork stays sharp on high-density phones and needs no network.
export function WalletArt () {
  return <Svg width="100%" height="100%" viewBox="0 0 340 226" accessible={false}>
    <Defs>
      <LinearGradient id="face" x1="0%" y1="0%" x2="95%" y2="100%">
        <Stop offset="0" stopColor="#236456"/><Stop offset="1" stopColor="#092b24"/>
      </LinearGradient>
      <LinearGradient id="edge" x1="0%" y1="0%" x2="0%" y2="100%">
        <Stop offset="0" stopColor="#e9ffb2"/><Stop offset="1" stopColor="#94c864"/>
      </LinearGradient>
      <ClipPath id="card"><Rect x="59" y="58" width="224" height="138" rx="22"/></ClipPath>
    </Defs>
    <Ellipse cx="170" cy="204" rx="112" ry="12" fill="#184737" opacity=".09"/>
    <G rotation="-12" origin="164,121">
      <Rect x="50" y="35" width="222" height="143" rx="22" fill="#6ba079" />
      <Rect x="50" y="30" width="222" height="143" rx="22" fill="url(#edge)" />
      <Line x1="74" y1="51" x2="145" y2="51" stroke="#406b43" strokeWidth="4" strokeLinecap="round"/>
    </G>
    <G rotation="6" origin="170,128">
      <Rect x="59" y="63" width="224" height="138" rx="22" fill="#071f1a"/>
      <Rect x="59" y="58" width="224" height="138" rx="22" fill="url(#face)"/>
      <G clipPath="url(#card)" stroke="#a3d496" fill="none" opacity=".48">
        {Array.from({ length: 19 }, (_,i) => <Circle key={i} cx="290" cy="193" r={36+i*6.2}/>)}
      </G>
      <G rotation="-45" origin="121,127" stroke="#d3f596" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Circle cx="105" cy="127" r="16"/><Path d="M121 127h35v11m-14-11v8"/>
      </G>
      <G fill="#d9e7da">{[0,1,2,3].map(i=><Circle key={i} cx={87+i*10} cy="175" r="2.4"/>)}</G>
    </G>
    <G rotation="-10" origin="267,77">
      <Circle cx="267" cy="80" r="38" fill="#527b46"/><Circle cx="267" cy="75" r="38" fill="url(#edge)"/>
      <Circle cx="267" cy="75" r="32" fill="none" stroke="#85af57" strokeWidth="1.5"/>
      <Path d="M277 62c-18-9-30 9-10 13s9 22-11 13m11-32v38" stroke="#1b4a3a" strokeWidth="4" strokeLinecap="round" fill="none"/>
    </G>
  </Svg>
}
