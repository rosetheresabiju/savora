require('dotenv').config();
const express = require('express'), mongoose = require('mongoose'), bcrypt = require('bcryptjs'),
  jwt = require('jsonwebtoken'), path = require('path');
const { MONGODB_URI, JWT_SECRET = 'change-me-in-production', PORT = 3000 } = process.env;
if (!MONGODB_URI) { console.error('Missing MONGODB_URI in .env file'); process.exit(1); }

const { Schema } = mongoose, ref = n => ({ type: Schema.Types.ObjectId, ref: n });
const User = mongoose.model('User', new Schema({ name: String, email: { type: String, unique: true }, hash: String, role: String }));
const Listing = mongoose.model('Listing', new Schema({ owner: ref('User'), shop: String, type: String, title: String, orig: Number, price: Number, qty: Number, time: String }, { timestamps: true }));
const Order = mongoose.model('Order', new Schema({ listing: ref('Listing'), customer: ref('User'), code: String, status: { type: String, default: 'Reserved' } }, { timestamps: true }));

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const sign = u => jwt.sign(u, JWT_SECRET, { expiresIn: '7d' });
const auth = role => (req, res, next) => {
  try {
    const u = jwt.verify((req.headers.authorization || '').slice(7), JWT_SECRET);
    if (role && u.role !== role) return res.status(403).json({ error: 'Not allowed' });
    req.user = u; next();
  } catch { res.status(401).json({ error: 'Please log in' }); }
};
const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Server error' }); });
const lst = l => ({ id: l._id, shop: l.shop, type: l.type, title: l.title, orig: l.orig, price: l.price, qty: l.qty, time: l.time });

app.post('/api/register', wrap(async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password || password.length < 6 || !['customer', 'admin'].includes(role))
    return res.status(400).json({ error: 'Name, email and a 6+ character password are required' });
  if (await User.findOne({ email: email.toLowerCase() })) return res.status(409).json({ error: 'Email already registered' });
  const u = await User.create({ name: name.trim(), email: email.toLowerCase(), hash: bcrypt.hashSync(password, 10), role });
  const user = { id: u._id, name: u.name, role: u.role };
  res.json({ token: sign(user), user });
}));

app.post('/api/login', wrap(async (req, res) => {
  const { email, password, role } = req.body;
  const u = await User.findOne({ email: (email || '').toLowerCase() });
  if (!u || !bcrypt.compareSync(password || '', u.hash)) return res.status(401).json({ error: 'Wrong email or password' });
  if (u.role !== role) return res.status(403).json({ error: `This is a ${u.role} account – switch the role above` });
  const user = { id: u._id, name: u.name, role: u.role };
  res.json({ token: sign(user), user });
}));

app.get('/api/listings', auth('customer'), wrap(async (req, res) =>
  res.json((await Listing.find().sort({ _id: -1 })).map(lst))));
app.get('/api/listings/mine', auth('admin'), wrap(async (req, res) =>
  res.json((await Listing.find({ owner: req.user.id }).sort({ _id: -1 })).map(lst))));
app.post('/api/listings', auth('admin'), wrap(async (req, res) => {
  const { type, title, orig, price, qty, time } = req.body;
  if (!title || !time || !(orig > 0) || !(price > 0) || price >= orig || !(qty >= 1))
    return res.status(400).json({ error: 'Fill all fields; discounted price must be lower than original' });
  await Listing.create({ owner: req.user.id, shop: req.user.name, type: type || 'Restaurant', title, orig, price, qty, time });
  res.json({ ok: true });
}));
app.delete('/api/listings/:id', auth('admin'), wrap(async (req, res) => {
  await Listing.deleteOne({ _id: req.params.id, owner: req.user.id });
  res.json({ ok: true });
}));

app.post('/api/orders', auth('customer'), wrap(async (req, res) => {
  // atomic: only decrement if stock is still > 0
  const l = await Listing.findOneAndUpdate({ _id: req.body.listingId, qty: { $gt: 0 } }, { $inc: { qty: -1 } });
  if (!l) return res.status(409).json({ error: 'Sold out' });
  const code = String(1000 + Math.floor(Math.random() * 9000));
  await Order.create({ listing: l._id, customer: req.user.id, code });
  res.json({ code });
}));
app.get('/api/orders/mine', auth('customer'), wrap(async (req, res) => {
  const os = await Order.find({ customer: req.user.id }).sort({ _id: -1 }).populate('listing');
  res.json(os.filter(o => o.listing).map(o => ({ id: o._id, code: o.code, status: o.status, title: o.listing.title, shop: o.listing.shop, time: o.listing.time, price: o.listing.price })));
}));
app.get('/api/orders/received', auth('admin'), wrap(async (req, res) => {
  const ids = (await Listing.find({ owner: req.user.id }, '_id')).map(l => l._id);
  const os = await Order.find({ listing: { $in: ids } }).sort({ _id: -1 }).populate('listing').populate('customer', 'name');
  res.json(os.map(o => ({ id: o._id, code: o.code, status: o.status, title: o.listing.title, cname: o.customer ? o.customer.name : '' })));
}));
app.patch('/api/orders/:id/pickup', auth('admin'), wrap(async (req, res) => {
  const ids = (await Listing.find({ owner: req.user.id }, '_id')).map(l => l._id);
  await Order.updateOne({ _id: req.params.id, listing: { $in: ids } }, { status: 'Picked up' });
  res.json({ ok: true });
}));

mongoose.connect(MONGODB_URI)
  .then(() => { console.log('MongoDB connected'); app.listen(PORT, () => console.log(`Savora running at http://localhost:${PORT}`)); })
  .catch(e => { console.error('MongoDB connection failed:', e.message); process.exit(1); });
