/**
 * Lógica da página de credenciamento
 */

const API_BASE = 'http://localhost:3001/api';

const state = {
  currentStep: 1,
  formData: {
    tipo: '',
    interesses: [],
    org_password: '',
    empresa: ''
  },
  isExisting: false,
  lookupLoading: false
};

// ─── Inicialização ──────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  initInputs();
  initStepNavigation();
  initSelectionUI();
  initModal();
  fetchCidades(); // Carrega as cidades para o datalist
});

function initInputs() {
  const cpfInput = document.getElementById('cpf_cnpj');
  const telInput = document.getElementById('telefone');

  // Máscara CPF/CNPJ e lookup
  cpfInput.addEventListener('input', (e) => {
    const raw = Utils.clean(e.target.value);
    e.target.value = Utils.maskDoc(raw);
    
    // Limpar erros de validação ao digitar
    clearErrors();
    
    if (raw.length === 11 || raw.length === 14) {
      // Fazemos o lookup independente do checksum para garantir que encontramos 
      // registros existentes, mesmo que o CPF/CNPJ original esteja inválido no banco.
      checkPessoa(raw);
    } else {
      clearLookup();
    }
  });

  // Máscara Telefone
  telInput.addEventListener('input', (e) => {
    e.target.value = Utils.maskPhone(e.target.value);
  });
}

// ─── Busca Cidades ──────────────────────────────────────────────────────────

async function fetchCidades() {
  const datalist = document.getElementById('cidades-list');
  try {
    const response = await fetch(`${API_BASE}/cidades`);
    if (!response.ok) return;
    
    const cidades = await response.json();
    datalist.innerHTML = cidades.map(c => `<option value="${c}">`).join('');
  } catch (err) {
    console.error('Erro ao buscar cidades:', err);
  }
}

// ─── Lookup Firebird ─────────────────────────────────────────────────────────

async function checkPessoa(doc) {
  const statusEl = document.getElementById('lookup-status');
  const bannerEl = document.getElementById('lookup-banner');
  
  if (state.lookupLoading) return;
  state.lookupLoading = true;
  
  statusEl.innerHTML = '<span class="spinner"></span>';
  
  try {
    const response = await fetch(`${API_BASE}/pessoa/${doc}`);
    const data = await response.json();
    
    if (data.found) {
      state.isExisting = true;
      const p = data.pessoa;
      
      // Preencher campos
      document.getElementById('nome').value = p.PES_RSOCIAL_NOME || '';
      document.getElementById('cidade').value = p.PES_CIDADE || '';
      document.getElementById('telefone').value = Utils.maskPhone(p.PES_CELULAR || p.PES_TELEFONE || '');
      document.getElementById('email').value = p.PES_EMAIL || '';
      
      statusEl.innerHTML = '✅';
      bannerEl.className = 'found';
      bannerEl.innerHTML = `<strong>Bem-vindo de volta!</strong> Identificamos seu cadastro. Seus dados foram carregados para atualização.`;
      bannerEl.classList.remove('hidden');
    } else {
      state.isExisting = false;
      statusEl.innerHTML = '✨';
      bannerEl.className = 'notfound';
      bannerEl.innerHTML = `<strong>Novo por aqui?</strong> Não encontramos seu documento. Complete o cadastro abaixo para garantir seu ingresso.`;
      bannerEl.classList.remove('hidden');
    }
  } catch (err) {
    console.error('Erro lookup:', err);
    statusEl.innerHTML = '❌';
  } finally {
    state.lookupLoading = false;
  }
}

function clearLookup() {
  document.getElementById('lookup-status').innerHTML = '';
  document.getElementById('lookup-banner').classList.add('hidden');
  state.isExisting = false;
}

// ─── Navegação entre Passos ──────────────────────────────────────────────────

function initStepNavigation() {
  // Step 1 -> 2
  document.getElementById('btn-step1-next').addEventListener('click', () => {
    if (validateStep1()) goToStep(2);
  });

  // Step 2 -> 1
  document.getElementById('btn-step2-back').addEventListener('click', () => {
    goToStep(1);
  });

  // Step 2 -> 3
  document.getElementById('btn-step2-next').addEventListener('click', () => {
    if (validateStep2()) {
      renderReview();
      goToStep(3);
    }
  });

  // Step 3 -> 2
  document.getElementById('btn-step3-back').addEventListener('click', () => {
    goToStep(2);
  });

  // SUBMIT
  document.getElementById('btn-submit').addEventListener('click', submitForm);
}

function goToStep(step) {
  // Update visibility
  document.querySelectorAll('.form-step').forEach(s => s.classList.remove('active'));
  document.getElementById(`step-${step}`).classList.add('active');
  
  // Update progress bar
  document.querySelectorAll('.progress-step').forEach((s, idx) => {
    const sNum = idx + 1;
    s.classList.remove('active', 'done');
    if (sNum === step) s.classList.add('active');
    if (sNum < step) s.classList.add('done');
  });
  
  state.currentStep = step;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ─── Seleção UI (Checkboxes e Radios customizados) ───────────────────────────

function initSelectionUI() {
  // Interesses (Multiple)
  document.querySelectorAll('.check-item').forEach(item => {
    item.addEventListener('click', () => {
      const checkbox = item.querySelector('input');
      checkbox.checked = !checkbox.checked;
      item.classList.toggle('selected', checkbox.checked);
      
      const val = item.getAttribute('data-value');
      if (checkbox.checked) {
        if (!state.formData.interesses.includes(val)) state.formData.interesses.push(val);
      } else {
        state.formData.interesses = state.formData.interesses.filter(i => i !== val);
      }
    });
  });

  // Tipo (Single)
  document.querySelectorAll('.radio-item').forEach(item => {
    item.addEventListener('click', () => {
      const val = item.getAttribute('data-value');
      
      if (val === 'Organização') {
        showOrgModal();
        return;
      }
      
      setParticipantType(val);
    });
  });
}

function setParticipantType(val) {
  state.formData.tipo = val;
  document.querySelectorAll('.radio-item').forEach(i => {
    i.classList.toggle('selected', i.getAttribute('data-value') === val);
    i.querySelector('input').checked = (i.getAttribute('data-value') === val);
  });

  // Mostrar/Ocultar campo Empresa se for Expositor
  const empresaContainer = document.getElementById('empresa-container');
  if (val === 'Expositor') {
    empresaContainer.classList.remove('hidden');
  } else {
    empresaContainer.classList.add('hidden');
    document.getElementById('empresa').value = '';
    state.formData.empresa = '';
  }
}

// ─── Modal Organização ────────────────────────────────────────────────────────

function initModal() {
  const modal = document.getElementById('modal-org');
  const cancelBtn = document.getElementById('btn-modal-cancel');
  const confirmBtn = document.getElementById('btn-modal-confirm');
  
  cancelBtn.addEventListener('click', () => {
    modal.classList.add('hidden');
    document.getElementById('org-password').value = '';
    document.getElementById('err-org-password').textContent = '';
  });
  
  confirmBtn.addEventListener('click', () => {
    const pass = document.getElementById('org-password').value;
    if (!pass) {
      document.getElementById('err-org-password').textContent = 'Digite a senha.';
      return;
    }
    
    // A senha real é validada no backend, mas aqui simulamos para a UI
    state.formData.org_password = pass;
    setParticipantType('Organização');
    modal.classList.add('hidden');
    document.getElementById('org-password').value = '';
  });
}

function showOrgModal() {
  document.getElementById('modal-org').classList.remove('hidden');
}

// ─── Validação ───────────────────────────────────────────────────────────────

function showError(id, msg) {
  const el = document.getElementById(`err-${id}`);
  if (el) el.textContent = msg;
  const input = document.getElementById(id);
  if (input) input.classList.add('error');
}

function clearErrors() {
  document.querySelectorAll('.form-error').forEach(el => el.textContent = '');
  document.querySelectorAll('.form-control').forEach(el => el.classList.remove('error'));
}

function validateStep1() {
  clearErrors();
  let valid = true;
  
  const doc = Utils.clean(document.getElementById('cpf_cnpj').value);
  const nome = document.getElementById('nome').value.trim();
  const cidade = document.getElementById('cidade').value.trim();
  const tel = Utils.clean(document.getElementById('telefone').value);
  const email = document.getElementById('email').value.trim();
  
  if (doc.length === 11) {
    if (!Utils.isValidCPF(doc)) { showError('cpf_cnpj', 'CPF inválido.'); valid = false; }
  } else if (doc.length === 14) {
    if (!Utils.isValidCNPJ(doc)) { showError('cpf_cnpj', 'CNPJ inválido.'); valid = false; }
  } else {
    showError('cpf_cnpj', 'Informe CPF (11) ou CNPJ (14).'); valid = false;
  }
  
  if (nome.length < 3) { showError('nome', 'Informe o nome completo.'); valid = false; }
  if (cidade.length < 2) { showError('cidade', 'Informe sua cidade.'); valid = false; }
  if (tel.length < 10) { showError('telefone', 'Telefone inválido.'); valid = false; }
  if (!Utils.isValidEmail(email)) { showError('email', 'E-mail inválido.'); valid = false; }
  
  if (valid) {
    state.formData.cpf_cnpj = doc;
    state.formData.nome = nome;
    state.formData.cidade = cidade;
    state.formData.telefone = tel;
    state.formData.email = email;
  }
  
  return valid;
}

function validateStep2() {
  clearErrors();
  let valid = true;
  
  if (state.formData.interesses.length === 0) {
    showError('interesses', 'Selecione ao menos um interesse.');
    valid = false;
  }
  
  if (!state.formData.tipo) {
    showError('tipo', 'Selecione o tipo de participante.');
    valid = false;
  }

  const empresa = document.getElementById('empresa').value.trim();
  if (state.formData.tipo === 'Expositor' && !empresa) {
    showError('empresa', 'O nome da empresa é obrigatório para expositores.');
    valid = false;
  } else {
    state.formData.empresa = empresa;
  }
  
  return valid;
}

// ─── Revisão ─────────────────────────────────────────────────────────────────

function renderReview() {
  const box = document.getElementById('review-content');
  const d = state.formData;
  
  box.innerHTML = `
    <div class="review-row"><span class="review-label">CPF/CNPJ:</span><span class="review-value">${Utils.maskDoc(d.cpf_cnpj)}</span></div>
    <div class="review-row"><span class="review-label">Nome:</span><span class="review-value">${d.nome}</span></div>
    <div class="review-row"><span class="review-label">E-mail:</span><span class="review-value">${d.email}</span></div>
    <div class="review-row"><span class="review-label">Telefone:</span><span class="review-value">${Utils.maskPhone(d.telefone)}</span></div>
    <div class="review-row"><span class="review-label">Cidade:</span><span class="review-value">${d.cidade}</span></div>
    <div class="review-row"><span class="review-label">Tipo:</span><span class="review-value">${d.tipo}</span></div>
    ${d.empresa ? `<div class="review-row"><span class="review-label">Empresa:</span><span class="review-value">${d.empresa}</span></div>` : ''}
    <div class="review-row"><span class="review-label">Interesses:</span><span class="review-value">${d.interesses.join(', ')}</span></div>
  `;
}

// ─── Submissão Final ─────────────────────────────────────────────────────────

async function submitForm() {
  const btn = document.getElementById('btn-submit');
  const alertArea = document.getElementById('alert-area');
  
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Processando...';
  alertArea.classList.add('hidden');
  
  try {
    const response = await fetch(`${API_BASE}/credenciamento`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state.formData)
    });
    
    const result = await response.json();
    
    if (response.ok) {
      showSuccess(result);
    } else {
      throw new Error(result.error || 'Erro ao processar cadastro.');
    }
  } catch (err) {
    alertArea.className = 'alert alert-error mt-2';
    alertArea.innerHTML = `⚠️ ${err.message}`;
    alertArea.classList.remove('hidden');
    btn.disabled = false;
    btn.innerHTML = '🎫 Confirmar Credenciamento';
  }
}

function showSuccess(result) {
  document.getElementById('form-card').classList.add('hidden');
  document.getElementById('success-card').classList.remove('hidden');
  
  const ticket = document.getElementById('success-ticket');
  const d = state.formData;
  
  document.getElementById('success-title').textContent = 
    result.action === 'updated' ? 'Credenciamento Atualizado!' : 'Credenciamento Realizado!';
  
  ticket.innerHTML = `
    <div class="ticket-row"><span class="ticket-label">Participante:</span><span class="ticket-value">${d.nome.toUpperCase()}</span></div>
    <div class="ticket-row"><span class="ticket-label">Tipo:</span><span class="ticket-value">${d.tipo.toUpperCase()}</span></div>
    <div class="ticket-row"><span class="ticket-label">Documento:</span><span class="ticket-value">${Utils.maskDoc(d.cpf_cnpj)}</span></div>
    <div class="ticket-row"><span class="ticket-label">Data:</span><span class="ticket-value">${new Date().toLocaleDateString()}</span></div>
  `;

  // Gerar QR Code com o celular
  const qrContainer = document.getElementById('qrcode');
  qrContainer.innerHTML = ''; // Limpa se houver anterior
  
  new QRCode(qrContainer, {
    text: Utils.maskPhone(d.telefone),
    width: 128,
    height: 128,
    colorDark: "#2c3e50",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.H
  });
}
