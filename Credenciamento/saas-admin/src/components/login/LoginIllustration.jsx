import React from 'react'

// Ilustracao propria da tela de login: cracha com QR Code no centro, cercado por
// icones de credenciamento (check-in, seguranca, inscritos, agenda...) ligados por linhas de luz.
// Tudo em SVG, sem imagens externas, para carregar rapido e ficar nitido em qualquer tela.

function IconTile({ x, y, children, delay = 0 }) {
  return (
    <g className="lg-ill-tile" style={{ animationDelay: `${delay}s` }} transform={`translate(${x} ${y})`}>
      <rect x="-26" y="-26" width="52" height="52" rx="14" fill="url(#lgTile)" stroke="#5cc8ff" strokeOpacity="0.75" strokeWidth="1.4" filter="url(#lgGlowSoft)" />
      <g fill="none" stroke="#c9ecff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </g>
    </g>
  )
}

function QrPattern() {
  // Padrao fixo (decorativo) de 9x9 modulos
  const rows = [
    '111010111',
    '101011101',
    '111001111',
    '000110000',
    '110101011',
    '001011100',
    '111000101',
    '101110110',
    '111001011'
  ]
  const size = 6
  return (
    <g transform="translate(-27 -2)">
      {rows.flatMap((row, r) => row.split('').map((cell, c) => (
        cell === '1'
          ? <rect key={`${r}-${c}`} x={c * size} y={r * size} width={size - 0.8} height={size - 0.8} rx="1" fill="#e6f6ff" />
          : null
      )))}
    </g>
  )
}

export default function LoginIllustration() {
  return (
    <svg className="lg-ill" viewBox="0 0 400 520" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Crachá digital com QR Code cercado por ícones de credenciamento">
      <defs>
        <radialGradient id="lgBg" cx="50%" cy="42%" r="70%">
          <stop offset="0%" stopColor="#123b7a" />
          <stop offset="55%" stopColor="#0a1c3f" />
          <stop offset="100%" stopColor="#050b1d" />
        </radialGradient>
        <radialGradient id="lgHalo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#3aa8ff" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#3aa8ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="lgBadge" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3ec5ff" />
          <stop offset="55%" stopColor="#1d6dff" />
          <stop offset="100%" stopColor="#1238a8" />
        </linearGradient>
        <linearGradient id="lgBadgeEdge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#bdf0ff" />
          <stop offset="100%" stopColor="#3b82f6" />
        </linearGradient>
        <linearGradient id="lgTile" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#123a78" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#0b2152" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="lgFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </linearGradient>
        <filter id="lgGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="lgGlowSoft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      <rect width="400" height="520" fill="url(#lgBg)" />

      {/* Composicao um pouco menor e mais alta, para o texto do rodape nao cobrir os icones */}
      <g transform="translate(30 -22) scale(0.85)">

      {/* Silhueta de predios ao fundo */}
      <g fill="#0d2550" opacity="0.9">
        <rect x="18" y="60" width="34" height="140" />
        <rect x="58" y="96" width="24" height="104" />
        <rect x="300" y="40" width="40" height="160" />
        <rect x="346" y="82" width="30" height="118" />
        <rect x="256" y="110" width="30" height="90" />
      </g>
      <g fill="#4cc3ff" opacity="0.5">
        {[70, 86, 102, 118, 134, 150, 166].map((y) => <rect key={`a${y}`} x="26" y={y} width="4" height="5" />)}
        {[70, 86, 102, 118, 134, 150].map((y) => <rect key={`b${y}`} x="38" y={y} width="4" height="5" />)}
        {[52, 70, 88, 106, 124, 142, 160, 178].map((y) => <rect key={`c${y}`} x="310" y={y} width="4" height="5" />)}
        {[52, 70, 88, 106, 124, 142].map((y) => <rect key={`d${y}`} x="324" y={y} width="4" height="5" />)}
      </g>

      {/* Piso com grade em perspectiva */}
      <path d="M0 380 L400 380 L400 520 L0 520 Z" fill="url(#lgFloor)" opacity="0.5" />
      <g stroke="#38bdf8" strokeOpacity="0.18" strokeWidth="1">
        {[-200, -120, -40, 40, 120, 200, 280, 360, 440, 520, 600].map((x) => (
          <line key={x} x1="200" y1="370" x2={x} y2="520" />
        ))}
        {[392, 410, 434, 464, 500].map((y) => <line key={y} x1="0" y1={y} x2="400" y2={y} />)}
      </g>

      {/* Halo e orbita */}
      <circle cx="200" cy="250" r="170" fill="url(#lgHalo)" />
      <ellipse className="lg-ill-orbit" cx="200" cy="250" rx="150" ry="150" fill="none" stroke="#5cc8ff" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="4 7" />
      <ellipse cx="200" cy="250" rx="118" ry="118" fill="none" stroke="#5cc8ff" strokeOpacity="0.25" strokeWidth="1" />

      {/* Linhas de luz ligando os icones ao cracha */}
      <g stroke="#5cc8ff" strokeOpacity="0.55" strokeWidth="1.4" filter="url(#lgGlowSoft)">
        <line x1="82" y1="140" x2="150" y2="200" />
        <line x1="318" y1="140" x2="250" y2="200" />
        <line x1="62" y1="282" x2="140" y2="270" />
        <line x1="338" y1="282" x2="260" y2="270" />
        <line x1="96" y1="404" x2="160" y2="340" />
        <line x1="304" y1="404" x2="240" y2="340" />
      </g>

      {/* Fita do cracha */}
      <path d="M182 60 L194 150 M218 60 L206 150" stroke="#1e5bd8" strokeWidth="10" strokeLinecap="round" />
      <rect x="186" y="142" width="28" height="18" rx="4" fill="#9fb7d9" />

      {/* Cracha */}
      <g className="lg-ill-badge" filter="url(#lgGlow)">
        <rect x="128" y="156" width="144" height="196" rx="20" fill="url(#lgBadge)" stroke="url(#lgBadgeEdge)" strokeWidth="2.5" />
        <rect x="190" y="166" width="20" height="6" rx="3" fill="#0b2152" opacity="0.6" />
        <circle cx="200" cy="208" r="22" fill="#0b2152" opacity="0.45" />
        <circle cx="200" cy="202" r="8" fill="#e6f6ff" />
        <path d="M186 222 Q200 208 214 222" fill="#e6f6ff" />
        <rect x="160" y="238" width="80" height="7" rx="3.5" fill="#e6f6ff" opacity="0.9" />
        <rect x="172" y="251" width="56" height="5" rx="2.5" fill="#e6f6ff" opacity="0.55" />
        <g transform="translate(200 268)">
          <rect x="-33" y="-8" width="66" height="66" rx="8" fill="#0b2152" opacity="0.55" />
          <QrPattern />
        </g>
      </g>

      {/* Icones ao redor */}
      <IconTile x={82} y={140} delay={0}>
        {/* reconhecimento facial */}
        <path d="M-12 -6 V-12 H-6 M6 -12 H12 V-6 M12 6 V12 H6 M-6 12 H-12 V6" />
        <circle cx="0" cy="-2" r="4.5" />
        <path d="M-7 8 Q0 1 7 8" />
      </IconTile>
      <IconTile x={318} y={140} delay={0.6}>
        {/* seguranca */}
        <path d="M0 -13 L11 -8 V0 C11 7 6 11 0 13 C-6 11 -11 7 -11 0 V-8 Z" />
        <path d="M-5 0 L-1 4 L6 -4" />
      </IconTile>
      <IconTile x={62} y={282} delay={1.2}>
        {/* cracha / documento */}
        <rect x="-13" y="-9" width="26" height="18" rx="3" />
        <circle cx="-5" cy="-1" r="3" />
        <path d="M-10 6 Q-5 2 0 6 M3 -3 H9 M3 2 H9" />
      </IconTile>
      <IconTile x={338} y={282} delay={1.8}>
        {/* digital */}
        <path d="M-8 6 C-9 -6 -2 -11 4 -9 C9 -7 10 -2 9 4" />
        <path d="M-4 9 C-5 -2 0 -6 3 -4 C6 -2 5 3 5 7" />
        <path d="M0 11 C0 4 0 0 0 -1" />
      </IconTile>
      <IconTile x={96} y={404} delay={2.4}>
        {/* inscritos */}
        <circle cx="-6" cy="-4" r="4" />
        <circle cx="7" cy="-4" r="4" />
        <path d="M-13 9 Q-6 1 1 9 M0 9 Q7 1 14 9" />
      </IconTile>
      <IconTile x={304} y={404} delay={3}>
        {/* agenda / check-in */}
        <rect x="-12" y="-10" width="24" height="22" rx="3" />
        <path d="M-12 -3 H12 M-6 -14 V-7 M6 -14 V-7" />
        <path d="M-5 5 L-1 8 L6 1" />
      </IconTile>

      </g>

      {/* Particulas */}
      <g fill="#a5e4ff">
        {[[40, 230], [360, 220], [120, 90], [280, 96], [30, 360], [372, 350], [200, 470], [150, 440], [250, 450]].map(([cx, cy], i) => (
          <circle key={i} className="lg-ill-dot" style={{ animationDelay: `${i * 0.4}s` }} cx={cx} cy={cy} r={i % 3 === 0 ? 2 : 1.3} />
        ))}
      </g>
    </svg>
  )
}
