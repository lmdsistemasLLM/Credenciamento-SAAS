import React from 'react'
import { Button, Input, Select, Table, Card, Modal, Skeleton, EmptyState, useToast } from '../components/ui'
import '../styles/login.css'

export default function DesignSystemPage(){
  const { add } = useToast()
  const [showModal, setShowModal] = React.useState(false)
  const [selectValue, setSelectValue] = React.useState('')
  return (
    <div style={{padding:24}}>
      <h1>Design System</h1>
      <div style={{display:'grid',gap:24}}>
        <Card title="Botões">
          <Button onClick={()=>add({message:'Toast info', type:'info'})}>Info</Button>
          <Button variant="secondary" onClick={()=>add({message:'Toast success', type:'success'})}>Success</Button>
          <Button variant="secondary" size="lg" style={{marginLeft:8}} onClick={()=>setShowModal(true)}>Abrir modal</Button>
        </Card>

        <Card title="Formulários">
          <div style={{display:'grid',gap:16,maxWidth:420}}>
            <Input label="Nome" placeholder="Digite seu nome" />
            <Input label="Email" placeholder="email@empresa.com" />
            <Select options={[{value:'one',label:'Opção 1'},{value:'two',label:'Opção 2'}]} value={selectValue} onChange={setSelectValue} />
            <Button onClick={()=>add({message:'Enviado', type:'success'})}>Enviar</Button>
          </div>
        </Card>

        <Card title="Tabela">
          <div style={{padding:'0 0 16px 0'}}>
            <Select options={[{value:'all',label:'Todos'},{value:'active',label:'Ativos'}]} value={selectValue} onChange={setSelectValue} />
          </div>
            <Table
              columns={[
                { key: 'name', title: 'Nome' },
                { key: 'status', title: 'Status' },
                { key: 'action', title: 'Ação', render: () => <Button variant="secondary" size="sm">Ver</Button> }
              ]}
              data={[
                { id: 1, name: 'Empresa A', status: 'Ativo' },
                { id: 2, name: 'Empresa B', status: 'Inativo' }
              ]}
            />
          <div style={{height:12}} />
          <Skeleton width="80%" height={16} />
          <div style={{height:16}} />
          <EmptyState title="Sem dados" description="Nenhum registro encontrado." action={<Button onClick={()=>add({message:'Tentar novamente', type:'info'})}>Tentar novamente</Button>} />
        </Card>
      </div>
      {showModal && (
        <Modal open={showModal} onClose={()=>setShowModal(false)} title="Modal de exemplo">
          <p>Conteúdo do modal</p>
          <Button onClick={()=>setShowModal(false)}>Fechar</Button>
        </Modal>
      )}
    </div>
  )
}
