var T = null, U = null, role = 'customer', mode = 'login', tab = 'browse', err = '', D = { L: [], O: [] };
try { T = localStorage.token || null; U = JSON.parse(localStorage.user || 'null'); } catch (e) {}
function $(s) { return document.querySelector(s); }
function save() { try { localStorage.token = T || ''; localStorage.user = JSON.stringify(U); } catch (e) {} }
async function api(p, m, b) {
  var r = await fetch('/api' + p, { method: m || 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (T || '') }, body: b ? JSON.stringify(b) : undefined });
  var d = await r.json(); if (!r.ok) throw new Error(d.error || 'Something went wrong'); return d;
}
function off(l) { return Math.round((1 - l.price / l.orig) * 100); }
async function load() {
  if (!U) return render();
  try {
    if (U.role == 'customer') { D.L = await api('/listings'); D.O = await api('/orders/mine'); }
    else { D.L = await api('/listings/mine'); D.O = await api('/orders/received'); }
  } catch (e) { return logout(); }
  render();
}
function render() { $('#app').innerHTML = U ? (U.role == 'customer' ? cust() : adm()) : login(); }
function login() {
  var c = role == 'customer', reg = mode == 'register';
  return '<div class="hero"><div class="logo">🍃</div><h1>Savora</h1><p class="mu">Rescue surplus food. Save up to 80%.</p></div><div class="card">' +
    '<div class="seg"><button class="' + (c ? 'on' : '') + '" onclick="setRole(\'customer\')">🛍️ Customer</button><button class="' + (c ? '' : 'on') + '" onclick="setRole(\'admin\')">🏨 Hotel Admin</button></div>' +
    (reg ? '<label>' + (c ? 'Your name' : 'Hotel / shop name') + '</label><input id="nm">' : '') +
    '<label>Email</label><input id="em" type="email"><label>Password</label><input id="pw" type="password">' +
    (err ? '<p class="er">' + err + '</p>' : '') +
    '<button class="btn" style="width:100%" onclick="go()">' + (reg ? 'Create account' : 'Log in') + '</button>' +
    '<button class="link" onclick="mode=\'' + (reg ? 'login' : 'register') + '\';err=\'\';render()">' + (reg ? 'Have an account? Log in' : 'New here? Create an account') + '</button></div>';
}
function setRole(r) { role = r; err = ''; render(); }
async function go() {
  var b = { email: $('#em').value, password: $('#pw').value, role: role };
  if (mode == 'register') b.name = $('#nm').value;
  try { var d = await api('/' + mode, 'POST', b); T = d.token; U = d.user; tab = U.role == 'admin' ? 'list' : 'browse'; err = ''; save(); load(); }
  catch (e) { err = e.message; render(); }
}
function logout() { T = U = null; save(); render(); }
function head(t) { return '<div class="top"><div><h2>' + t + '</h2><span class="mu">Hi, ' + U.name + ' (' + (U.role == 'admin' ? 'Hotel Admin' : 'Customer') + ')</span></div><button class="btn sec" onclick="logout()">Log out</button></div>'; }
function tabs(a) { return '<div class="tabs">' + a.map(function (x) { return '<button class="' + (tab == x[0] ? 'on' : '') + '" onclick="tab=\'' + x[0] + '\';render()">' + x[1] + '</button>'; }).join('') + '</div>'; }
function cust() {
  var h = head('Surplus deals near you') + tabs([['browse', 'Browse'], ['orders', 'My orders (' + D.O.length + ')']]);
  if (tab == 'browse') h += D.L.map(function (l) {
    return '<div class="card"><div class="row"><div><span class="stat">' + l.type + '</span><h3 style="margin-top:6px">' + l.title + '</h3><div class="mu">' + l.shop + ' · Pickup ' + l.time + '</div></div><span class="badge">' + off(l) + '% OFF</span></div>' +
      '<div class="row" style="margin-top:12px"><div><span class="price">₹' + l.price + '</span><span class="old">₹' + l.orig + '</span><div class="mu">' + (l.qty > 0 ? l.qty + ' left' : 'Sold out') + '</div></div><button class="btn" ' + (l.qty < 1 ? 'disabled' : '') + ' onclick="reserve(\'' + l.id + '\')">Reserve</button></div></div>';
  }).join('') || '<div class="card mu">No deals right now.</div>';
  else h += D.O.map(function (o) { return '<div class="card"><div class="row"><div><h3>' + o.title + '</h3><div class="mu">' + o.shop + ' · Pickup ' + o.time + '</div><div class="mu">Pay ₹' + o.price + ' at pickup · Code <b>' + o.code + '</b></div></div><span class="stat">' + o.status + '</span></div></div>'; }).join('') || '<div class="card mu">No reservations yet.</div>';
  return h;
}
async function reserve(id) { try { await api('/orders', 'POST', { listingId: id }); tab = 'orders'; } catch (e) { alert(e.message); } load(); }
function adm() {
  var h = head(U.name) + tabs([['list', 'My listings'], ['add', '+ New listing'], ['ords', 'Orders (' + D.O.length + ')']]);
  if (tab == 'add') h += '<div class="card"><label>Item title</label><input id="a1"><div class="g2"><div><label>Original price (₹)</label><input id="a2" type="number"></div><div><label>Discounted price (₹)</label><input id="a3" type="number"></div></div><div class="g2"><div><label>Quantity</label><input id="a4" type="number" value="5"></div><div><label>Business type</label><select id="a6"><option>Restaurant</option><option>Bakery</option><option>Cafe</option><option>Supermarket</option></select></div></div><label>Pickup window</label><input id="a5" placeholder="e.g. 9:00-10:00 PM"><button class="btn" style="width:100%" onclick="addL()">Publish listing</button><p id="ae" class="er"></p></div>';
  else if (tab == 'ords') h += D.O.map(function (o) { return '<div class="card"><div class="row"><div><h3>' + o.title + '</h3><div class="mu">Customer: ' + o.cname + ' · Code <b>' + o.code + '</b></div></div>' + (o.status == 'Reserved' ? '<button class="btn" onclick="pick(\'' + o.id + '\')">Mark picked up</button>' : '<span class="stat">' + o.status + '</span>') + '</div></div>'; }).join('') || '<div class="card mu">No orders yet.</div>';
  else h += D.L.map(function (l) { return '<div class="card"><div class="row"><div><h3>' + l.title + '</h3><div class="mu">Pickup ' + l.time + ' · ' + l.qty + ' left</div><span class="price">₹' + l.price + '</span><span class="old">₹' + l.orig + '</span> <span class="badge">' + off(l) + '% OFF</span></div><button class="btn sec" onclick="delL(\'' + l.id + '\')">Remove</button></div></div>'; }).join('') || '<div class="card mu">No listings yet.</div>';
  return h;
}
async function addL() {
  try { await api('/listings', 'POST', { title: $('#a1').value.trim(), orig: +$('#a2').value, price: +$('#a3').value, qty: +$('#a4').value, type: $('#a6').value, time: $('#a5').value.trim() }); tab = 'list'; load(); }
  catch (e) { $('#ae').textContent = e.message; }
}
async function delL(id) { await api('/listings/' + id, 'DELETE'); load(); }
async function pick(id) { await api('/orders/' + id + '/pickup', 'PATCH'); load(); }
load();