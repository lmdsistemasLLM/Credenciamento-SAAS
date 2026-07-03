Design System - Inicial

Overview
- Tokens are defined in `src/design/system.css` (colors, spacing, radii, typography).
- Components live under `src/components/ui`.

Components
- `Button` — variants: `primary`, `secondary`. Sizes: `sm`, `md`, `lg`.
  Usage: `import { Button } from 'src/components/ui'`

- `Input` — simple labeled input with `error` prop.

- `Card` — titled card container.

Examples

```jsx
import React from 'react'
import { Button, Input, Card } from '../components/ui'

export default function Example(){
  return (
    <Card title="Exemplo">
      <Input label="Nome" placeholder="Seu nome" />
      <div style={{marginTop:12}}>
        <Button variant="primary">Salvar</Button>
        <Button variant="secondary" style={{marginLeft:8}}>Cancelar</Button>
      </div>
    </Card>
  )
}
```

Next
- Add `Select`, `Table`, `Modal`, `Toast`, `Skeleton`, `EmptyState`.
