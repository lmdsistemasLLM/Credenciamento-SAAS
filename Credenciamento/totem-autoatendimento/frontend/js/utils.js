/**
 * Utilitários para validação e máscaras
 */

const Utils = {
  // Limpa caracteres não numéricos
  clean(val) {
    return val ? val.replace(/\D/g, '') : '';
  },

  // Máscara para CPF ou CNPJ
  maskDoc(val) {
    const v = this.clean(val);
    if (v.length <= 11) {
      return v
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d{1,2})/, '$1-$2')
        .replace(/(-\d{2})\d+?$/, '$1');
    } else {
      return v
        .replace(/(\d{2})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1/$2')
        .replace(/(\d{4})(\d{1,2})/, '$1-$2')
        .replace(/(-\d{2})\d+?$/, '$1');
    }
  },

  // Máscara para Telefone
  maskPhone(val) {
    let v = this.clean(val);
    if (v.length > 11) v = v.substring(0, 11);
    
    if (v.length <= 10) {
      return v
        .replace(/(\d{2})(\d)/, '($1) $2')
        .replace(/(\d{4})(\d)/, '$1-$2')
        .replace(/(-\d{4})\d+?$/, '$1');
    } else {
      return v
        .replace(/(\d{2})(\d)/, '($1) $2')
        .replace(/(\d{5})(\d)/, '$1-$2')
        .replace(/(-\d{4})\d+?$/, '$1');
    }
  },

  // Validação completa de CPF
  isValidCPF(cpf) {
    const v = this.clean(cpf);
    if (v.length !== 11) return false;

    // Impede CPFs com todos os dígitos iguais (ex: 111.111.111-11)
    if (/^(\d)\1+$/.test(v)) return false;

    // Validação do primeiro dígito
    let s = 0;
    for (let i = 0; i < 9; i++) s += parseInt(v.charAt(i)) * (10 - i);
    let r = (s * 10) % 11;
    if (r === 10 || r === 11) r = 0;
    if (r !== parseInt(v.charAt(9))) return false;

    // Validação do segundo dígito
    s = 0;
    for (let i = 0; i < 10; i++) s += parseInt(v.charAt(i)) * (11 - i);
    r = (s * 10) % 11;
    if (r === 10 || r === 11) r = 0;
    return r === parseInt(v.charAt(10));
  },

  // Validação completa de CNPJ
  isValidCNPJ(cnpj) {
    const v = this.clean(cnpj);
    if (v.length !== 14) return false;

    // Impede CNPJs com todos os dígitos iguais
    if (/^(\d)\1+$/.test(v)) return false;

    // Validação do primeiro dígito (13º)
    let size = v.length - 2;
    let numbers = v.substring(0, size);
    let digits = v.substring(size);
    let sum = 0;
    let pos = size - 7;
    for (let i = size; i >= 1; i--) {
      sum += numbers.charAt(size - i) * pos--;
      if (pos < 2) pos = 9;
    }
    let result = sum % 11 < 2 ? 0 : 11 - (sum % 11);
    if (result != digits.charAt(0)) return false;

    // Validação do segundo dígito (14º)
    size = size + 1;
    numbers = v.substring(0, size);
    sum = 0;
    pos = size - 7;
    for (let i = size; i >= 1; i--) {
      sum += numbers.charAt(size - i) * pos--;
      if (pos < 2) pos = 9;
    }
    result = sum % 11 < 2 ? 0 : 11 - (sum % 11);
    return result == digits.charAt(1);
  },

  // Validação de E-mail
  isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }
};
