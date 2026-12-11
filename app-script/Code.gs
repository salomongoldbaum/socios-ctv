/**
 * Envío de correos para la app "Actualización de registro de socios"
 * Club de Tiro Vitacura. Se instala en la cuenta clubdetirovitacura@gmail.com.
 * Solo ENVÍA correos (no lee la bandeja). No guarda datos de socios.
 */
var REMITENTE = 'Club de Tiro Vitacura';
var MAX_POR_HORA = 60;

/** Paso 1: ejecute esta función una vez. Muestra la llave secreta en el registro. */
function configurar() {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('KEY');
  if (!key) { key = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); props.setProperty('KEY', key); }
  Logger.log('LLAVE SECRETA (cópiela en la app, en Configuración): ' + key);
}

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    var key = PropertiesService.getScriptProperties().getProperty('KEY');
    if (!key || d.key !== key) return out({ ok: false, error: 'Llave incorrecta' });
    var cache = CacheService.getScriptCache();
    var n = Number(cache.get('n') || 0);
    if (n >= MAX_POR_HORA) return out({ ok: false, error: 'Demasiados correos en la última hora' });
    cache.put('n', String(n + 1), 3600);

    if (d.type === 'test') {
      var me = Session.getEffectiveUser().getEmail();
      MailApp.sendEmail({ to: me, name: REMITENTE, subject: 'Prueba de la app de socios', htmlBody: wrap('<p>La app de socios está conectada correctamente con este correo.</p>') });
      return out({ ok: true, to: me });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.to || '')) return out({ ok: false, error: 'Correo de destino no válido' });
    var name = esc(d.name || '');
    if (d.type === 'verify' && /^\d{6}$/.test(d.code || '')) {
      MailApp.sendEmail({ to: d.to, name: REMITENTE, subject: 'Tu código de confirmación: ' + d.code,
        htmlBody: wrap('<p>Hola ' + name + ',</p><p>Escribe este código en la tablet del club para confirmar tu correo:</p>' +
          '<p style="font-size:34px;font-weight:bold;letter-spacing:8px;color:#e8452c">' + d.code + '</p>' +
          '<p style="color:#6b7280">Si no fuiste tú, ignora este mensaje.</p>') });
      return out({ ok: true });
    }
    if (d.type === 'coupon' && /^CTV-[A-Z0-9]{6}$/.test(d.code || '')) {
      var pct = Number(d.pct) || 5;
      MailApp.sendEmail({ to: d.to, name: REMITENTE, subject: 'Tu ' + pct + '% de descuento en Club de Tiro Vitacura',
        htmlBody: wrap('<p>Hola ' + name + ',</p><p>Gracias por actualizar tus datos. Este es tu código de <b>' + pct + '% de descuento</b>:</p>' +
          '<p style="font-size:30px;font-weight:bold;letter-spacing:2px;color:#e8452c;border:2px dashed #e8452c;padding:12px;text-align:center">' + d.code + '</p>' +
          '<p>Muéstralo en caja del Club de Tiro Vitacura o de Armería del Pozo.</p>' +
          '<p style="color:#6b7280">Puedes recibir un nuevo código cada 12 meses al actualizar tus datos.</p>') });
      return out({ ok: true });
    }
    return out({ ok: false, error: 'Solicitud no válida' });
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) });
  }
}

function wrap(body) {
  return '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#151b2c">' +
    '<div style="background:#151b2c;color:#fff;padding:14px 18px;font-weight:bold">CLUB DE TIRO <span style="color:#e8452c">VITACURA</span></div>' +
    '<div style="padding:18px;font-size:16px;line-height:1.5">' + body + '</div>' +
    '<div style="padding:10px 18px;font-size:12px;color:#6b7280">Club de Tiro Vitacura · RUT 65.221.907-1 · Para ejercer tus derechos sobre tus datos personales escribe a clubdetirovitacura@gmail.com</div></div>';
}
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
