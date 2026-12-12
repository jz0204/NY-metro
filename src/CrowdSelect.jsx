import React from 'react'

export default function CrowdSelect({ mode, setMode }) {
  return (
    <label>
      Commuters
      <select value={mode} onChange={(e) => setMode(e.target.value)}>
        <option value="auto">Automatic</option>
        <option value="regular">Regular</option>
        <option value="light">Light</option>
        <option value="off">Off</option>
      </select>
    </label>
  )
}
