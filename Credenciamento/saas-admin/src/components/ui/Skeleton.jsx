import React from 'react'
import './skeleton.css'

export default function Skeleton({ width='100%', height=16, style={}, className='' }){
  return (
    <div className={`ds-skeleton ${className}`} style={{width, height, ...style}} />
  )
}
