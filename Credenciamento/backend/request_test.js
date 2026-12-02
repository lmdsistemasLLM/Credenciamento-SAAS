(async function(){
  try{
    const loginRes = await fetch('http://localhost:3002/api/v1/auth/login?tenant=empresa-teste', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@empresa-teste.com', senha: 'admin123' })
    });
    const loginJson = await loginRes.json().catch(()=>null);
    console.log('LOGIN', loginRes.status, JSON.stringify(loginJson));

    const token = loginJson?.data?.accessToken || '';
    const settingsRes = await fetch('http://localhost:3002/api/v1/admin/settings', {
      headers: { Authorization: `Bearer ${token}` }
    });
    const settingsText = await settingsRes.text().catch(()=>null);
    console.log('GET SETTINGS', settingsRes.status, settingsText);
  } catch (err) {
    console.error('ERROR', err);
  }
})();
