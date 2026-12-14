async () => {
  const put = (id, value) => {
    const field = document.getElementById(id);
    if (!field) throw Error('Veld ontbreekt: '+id);
    field.value = value;
    if (field.value!==String(value)) throw Error('Waarde geweigerd: '+id);
  };
  const result = {};
  const check = (name, action) => {
    try {result[name] = action()===true}
    catch(e){result[name]=String(e)}
  };
  data.klanten=[{naam:'Test',id:'k1'}];
  data.projecten=[{naam:'Proef',klant:'Test'}];
  render();
  check('klantcontact',()=>{
    gioClientsInit();gioOpenClient(data.klanten[0].klantNr||'k1');
    put('gioContactName','Contact');gioAddClientContact();
    return data.klanten[0].contactpersonen[0].naam==='Contact';
  });
  check('planning',()=>{
    gioPlanNew();put('gioPlanStart',today());put('gioPlanEnd',today());
    put('gioPlanTimeStart','10:00');put('gioPlanTimeEnd','09:00');gioPlanSave();
    if(data.planning.length)return false;
    put('gioPlanTimeEnd','11:00');gioPlanSave();
    return data.planning.length===1;
  });
  check('taak',()=>{
    put('gioTodoTitle','Taak');gioTodoAdd();
    const id=data.todos[0].id;gioTodoComplete(id);
    if(data.todos[0].status!=='Klaar')return false;
    gioTodoReopen(id);
    if(data.todos[0].status!=='Open')return false;
    return data.todos[0].title==='Taak';
  });
  check('afspraak',()=>{
    put('gioAppointmentTitle','Afspraak');put('gioAppointmentDate',today());gioAppointmentAdd();
    return data.afspraken[0].title==='Afspraak';
  });
  check('werkboek',()=>{
    gioWbInit();put('wbProTitle','Test');gioWbSave();return data.werkboek.length===1;
  });
  check('gereedschap',()=>{
    gioNewTool();put('gioToolName','Test');gioSaveTool();return data.gereedschap[0].naam==='Test';
  });
  check('voertuig',()=>{
    gioNewVehicle();put('gioVehiclePlate','test01');gioSaveVehicle();
    return data.voertuigen[0].kenteken==='TEST01';
  });
  check('voorraad',()=>{
    gioStockNew();put('gioStockName','Artikel');put('gioStockAmount',4);gioStockSave();
    return data.voorraad[0].aantal===4;
  });
  check('uren',()=>{
    gioHoursManualNew();put('gioHoursEditClient','Test');put('gioHoursEditProject','Proef');
    put('gioHoursEditDate',today());put('gioHoursEditStart','08:00');put('gioHoursEditEnd','10:30');
    put('gioHoursEditPause',30);gioHoursSaveEdit();
    return data.uren[0].uren===2&&data.uren[0].bedrag===70;
  });
  check('materiaal',()=>{
    gioMatNew();put('gioMatAmount',20);put('gioMatProject','Proef');gioMatSave();
    return data.materiaal[0].bedrag===20;
  });
  check('uitgave',()=>{
    gioExpenseNew();put('gioExpenseAmount',10);put('gioExpenseProject','Proef');
    document.getElementById('gioExpenseRecharge').checked=true;gioExpenseSave();
    return data.uitgaven[0].bedrag===10&&data.uitgaven[0].doorberekenen;
  });
  check('offerte',()=>{
    gioNewOffer();put('gioOfferClient','Test');put('gioOfferProject','Proef');
    gioOfferLineChange(0,'prijs',100);gioSaveOffer();
    return data.offertes[0].regels[0].prijs===100;
  });
  check('factuur',()=>{
    gioNewInvoice();put('gioInvoiceClient','Test');put('gioInvoiceProject','Proef');
    gioInvoiceLineChange(0,'prijs',100);gioSaveInvoice();gioOpenPayment(data.facturen[0].id);
    return document.getElementById('gioPaymentAmount').value==='121.00';
  });
  check('opslagfout betaling',()=>{
    const set=Storage.prototype.setItem;
    const history=data.facturen[0].historie.length;
    Storage.prototype.setItem=function(key,value){
      if(key==='gioTestBetaald')throw new DOMException('Vol','QuotaExceededError');
      return set.call(this,key,value);
    };
    try{
      put('gioPaymentAmount',50);gioSavePayment();
      return data.klantBetalingen.length===0 && data.facturen[0].historie.length===history
        && document.getElementById('gioPaymentAmount').value==='50';
    }finally{Storage.prototype.setItem=set}
  });
  check('deelbetaling',()=>{
    put('gioPaymentAmount',50);gioSavePayment();gioSavePayment();gioOpenPayment(data.facturen[0].id);
    return document.getElementById('gioPaymentAmount').value==='71.00';
  });
  check('overbetaling',()=>{
    put('gioPaymentAmount',71.01);gioSavePayment();
    return data.klantBetalingen.length===1;
  });
  check('eindbetaling',()=>{
    put('gioPaymentAmount',71);gioSavePayment();gioSavePayment();
    gioOpenPayment(data.facturen[0].id);
    return data.klantBetalingen.length===2&&document.getElementById('gioPaymentAmount').value==='0.00';
  });
  check('medewerker',()=>{
    put('medNaam','Medewerker');put('medUurtarief',42);gioMedewerkerOpslaan();
    return data.medewerkers[0].uurtarief===42;
  });
  check('back-up',()=>{
    gioGuardBackupNow();
    const [backup]=JSON.parse(localStorage.getItem('gioAutoBackupsV016'));
    return backup.data.facturen.length===1 && backup.data.klantBetalingen.length===2;
  });
  return result;
}
