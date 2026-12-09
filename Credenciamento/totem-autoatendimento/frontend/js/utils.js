/**
 * Utilitários para validação e máscaras
 */

const Utils = {
  // Limpa caracteres não numéricos
  clean(val) {
    return val ? val.replace(/\D/g, '') : '';
  },

  // CPF/CNPJ: mantem letras e numeros, em maiusculas (CNPJ alfanumerico).
  cleanDoc(val) {
    return val ? String(val).replace(/[^0-9A-Za-z]/g, '').toUpperCase() : '';
  },

  // Máscara para CPF ou CNPJ (ate 11 numeros = CPF; acima disso ou com letra = CNPJ)
  maskDoc(val) {
    const v = this.cleanDoc(val).slice(0, 14);
    if (!/[A-Z]/.test(v) && v.length <= 11) {
      return v
        .replace(/^(\d{3})(\d)/, '$1.$2')
        .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
        .replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
    }
    const parts = [v.slice(0, 2), v.slice(2, 5), v.slice(5, 8), v.slice(8, 12), v.slice(12, 14)];
    let out = parts[0];
    if (parts[1]) out += '.' + parts[1];
    if (parts[2]) out += '.' + parts[2];
    if (parts[3]) out += '/' + parts[3];
    if (parts[4]) out += '-' + parts[4];
    return out;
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

  // Validação completa de CNPJ (numerico ou alfanumerico): cada caractere vale
  // codigoASCII - 48; pesos de 2 a 9 da direita para a esquerda.
  isValidCNPJ(cnpj) {
    const v = this.cleanDoc(cnpj);
    if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(v)) return false;

    // Impede CNPJs com todos os caracteres iguais
    if (/^(.)\1+$/.test(v)) return false;

    const digit = (base) => {
      let sum = 0;
      let weight = 2;
      for (let i = base.length - 1; i >= 0; i--) {
        sum += (base.charCodeAt(i) - 48) * weight;
        weight = weight === 9 ? 2 : weight + 1;
      }
      const rest = sum % 11;
      return rest < 2 ? 0 : 11 - rest;
    };

    return digit(v.slice(0, 12)) === Number(v[12]) && digit(v.slice(0, 13)) === Number(v[13]);
  },

  // Validação de E-mail
  isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }
};
