(async function(){
  try{
    // login
    const loginRes = await fetch('http://localhost:3002/api/v1/auth/login?tenant=empresa-teste', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@empresa-teste.com', senha: 'admin123' })
    });
    const loginJson = await loginRes.json().catch(()=>null);
    console.log('LOGIN', loginRes.status, loginJson?.meta?.requestId || null);
    const token = loginJson?.data?.accessToken || '';

    // GET before
    const g1 = await fetch('http://localhost:3002/api/v1/admin/settings', { headers: { Authorization: `Bearer ${token}` } });
    const j1 = await g1.json().catch(()=>null);
    console.log('GET_BEFORE', g1.status, JSON.stringify(j1?.data?.settings || null));

    // PUT update
    const payload = { footerText: 'Saved via request_cycle', brandingSettings: { companyName: 'Persist Test' } };
    const p = await fetch('http://localhost:3002/api/v1/admin/settings', { method: 'PUT', headers: { 'content-type':'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
    const jp = await p.json().catch(()=>null);
    console.log('PUT', p.status, jp?.meta?.requestId || null, jp?.data?.settings?.updatedAt || null);

    // GET after save
    const g2 = await fetch('http://localhost:3002/api/v1/admin/settings', { headers: { Authorization: `Bearer ${token}` } });
    const j2 = await g2.json().catch(()=>null);
    console.log('GET_AFTER', g2.status, JSON.stringify(j2?.data?.settings || null));
  } catch (err) {
    console.error('ERROR', err);
  }
})();
