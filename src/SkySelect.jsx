import React from 'react'
import { skies } from './sky.js'

export default function SkySelect({ mode, setMode }) {
  return (
    <label>
      Outdoor light
      <select value={mode} onChange={(e) => setMode(e.target.value)}>
        {Object.entries(skies).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </label>
  )
}
