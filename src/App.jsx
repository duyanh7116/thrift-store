import React, { useState, useEffect, useRef } from 'react';
import { Carousel } from 'react-bootstrap';
import { auth, db } from './firebase';
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, updateProfile
} from 'firebase/auth';
import {
  collection, addDoc, onSnapshot, query, orderBy,
  serverTimestamp, doc, updateDoc, deleteDoc, limit
} from 'firebase/firestore';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';

// --- CSS CUSTOM ---
const customStyles = `
  :root { 
    --primary-color: #ff8c00; 
    --bg-main: #ffffff; 
    --price-color: #ff4500; 
  }
  body { background-color: var(--bg-main) !important; font-family: 'Segoe UI', sans-serif; }
  .price-orange { color: #ff8c00 !important; font-weight: bold; }
  .btn-primary { background-color: var(--primary-color) !important; border-color: var(--primary-color) !important; }
  .text-primary { color: var(--primary-color) !important; }
  .btn-cart-white { background-color: #ffffff !important; color: var(--primary-color) !important; border: none; }
  .price-orange { color: var(--price-color) !important; font-weight: bold; }
  .product-card { border: none; border-radius: 15px; transition: all 0.3s ease; overflow: hidden; background: #fff; cursor: pointer; position: relative; }
  .product-card:hover { transform: translateY(-5px); box-shadow: 0 12px 25px rgba(0,0,0,0.1); }
  .sold-overlay { position: absolute; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); color: white; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 1.2rem; z-index: 2; }
  .chat-window { width: 350px; height: 500px; border-radius: 15px 15px 0 0; }
  .msg-item { border-radius: 18px; padding: 8px 15px; font-size: 0.9rem; max-width: 80%; }
  .msg-mine { background: var(--primary-color); color: white; align-self: flex-end; }
  .msg-theirs { background: #ffffff; color: black; align-self: flex-start; }
`;
function App() {
  // --- STATES ---
  const [user, setUser] = useState(null);
  const [items, setItems] = useState([]);
  const [cart, setCart] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Tất cả');
  const [priceRange, setPriceRange] = useState('all');
  const [sortOrder, setSortOrder] = useState('none');

  // UI States
  const [isRegistering, setIsRegistering] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showPostModal, setShowPostModal] = useState(false);
  const [showCartModal, setShowCartModal] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [editingProduct, setEditingProduct] = useState(null);

  // Form States
  const [authForm, setAuthForm] = useState({ email: '', password: '', name: '' });
  const [postForm, setPostForm] = useState({ name: '', price: '', desc: '', cond: 100, cat: 'Khác', imgFile: null });
  const [checkoutForm, setCheckoutForm] = useState({ name: '', phone: '', address: '' });

  // Chat States
  const [showChat, setShowChat] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [newMsg, setNewMsg] = useState('');
  const chatEndRef = useRef(null);

  const categoriesList = ["Đồ Công Nghệ", "Quần Áo & Giày", "Sách & Giáo Trình", "Đồ Dùng Học Tập", "Khác"];
  const isAdmin = user && (user.email === "anh@gmail.com" || user.email === "duyanh.agu@gmail.com" || user.email === "admin@test.com");

  // --- FIREBASE SYNC ---
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (u) => setUser(u));
    const qProducts = query(collection(db, "products"), orderBy("createdAt", "desc"));
    const unsubProducts = onSnapshot(qProducts, (snap) => setItems(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
    const qChat = query(collection(db, "messages"), orderBy("createdAt", "asc"), limit(50));
    const unsubChat = onSnapshot(qChat, (snap) => setChatMessages(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
    return () => { unsubAuth(); unsubProducts(); unsubChat(); };
  }, []);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chatMessages]);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setPostForm({ ...postForm, imgFile: reader.result });
      reader.readAsDataURL(file);
    }
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    try {
      if (isRegistering) {
        const u = await createUserWithEmailAndPassword(auth, authForm.email, authForm.password);
        await updateProfile(u.user, { displayName: authForm.name });
      } else {
        await signInWithEmailAndPassword(auth, authForm.email, authForm.password);
      }
      setShowAuthModal(false);
    } catch (err) { alert("Lỗi: " + err.message); }
  };

  const handlePost = async (e) => {
    e.preventDefault();
    if (!user) return setShowAuthModal(true);
    if (!postForm.imgFile) return alert("Vui lòng chọn ảnh sản phẩm!");

    await addDoc(collection(db, "products"), {
      name: postForm.name,
      price: Number(postForm.price),
      description: postForm.desc,
      condition: Number(postForm.cond),
      category: postForm.cat,
      imageUrls: [postForm.imgFile],
      status: 'available',
      sellerId: user.uid,
      createdAt: serverTimestamp()
    });
    alert("Đã đăng bài thành công!");
    setShowPostModal(false);
    setPostForm({ name: '', price: '', desc: '', cond: 100, cat: 'Khác', imgFile: null });
  };

  const handlePayment = async () => {
    if (!checkoutForm.name || !checkoutForm.phone || !checkoutForm.address) return alert("Vui lòng nhập đầy đủ thông tin!");
    try {
      // 1. Tạo đơn hàng lưu vào lịch sử
      await addDoc(collection(db, "orders"), {
        buyerId: user.uid,
        buyerName: checkoutForm.name,
        buyerPhone: checkoutForm.phone,
        buyerAddress: checkoutForm.address,
        items: cart.map(item => ({
          id: item.id,
          name: item.name,
          price: item.price,
          imageUrl: item.imageUrls?.[0]
        })),
        totalPrice: cart.reduce((s, i) => s + i.price, 0),
        createdAt: serverTimestamp()
      });

      // 2. Cập nhật trạng thái sản phẩm thành 'sold'
      for (const item of cart) {
        await updateDoc(doc(db, "products", item.id), { status: 'sold' });
      }

      alert(`Thanh toán thành công! Bạn có thể xem lại trong Lịch sử mua hàng.`);
      setCart([]);
      setShowCartModal(false);
    } catch (err) { alert("Lỗi thanh toán: " + err.message); }
  };
  const [showOrderHistory, setShowOrderHistory] = useState(false);
  const [orders, setOrders] = useState([]);

  // Lấy dữ liệu đơn hàng
  useEffect(() => {
    const qOrders = query(collection(db, "orders"), orderBy("createdAt", "desc"));
    const unsubOrders = onSnapshot(qOrders, (snap) => {
      const allOrders = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      // Nếu là admin thì xem hết, nếu là khách thì chỉ xem đơn của mình
      if (isAdmin) {
        setOrders(allOrders);
      } else {
        setOrders(allOrders.filter(o => o.buyerId === user?.uid));
      }
    });
    return () => unsubOrders();
  }, [user, isAdmin]);

  const handleUpdateProduct = async (e) => {
    e.preventDefault();
    await updateDoc(doc(db, "products", editingProduct.id), {
      name: editingProduct.name,
      price: Number(editingProduct.price),
      description: editingProduct.description,
      condition: Number(editingProduct.condition),
      status: editingProduct.status
    });
    setEditingProduct(null);
    alert("Cập nhật thành công!");
  };

  const addToCart = (item) => {
    if (!user) return setShowAuthModal(true);
    if (item.status === 'sold') return alert("Sản phẩm này đã bán rồi!");
    if (cart.find(i => i.id === item.id)) return alert("Sản phẩm đã có trong giỏ!");
    setCart([...cart, item]);
    alert("Đã thêm vào giỏ hàng!");
  };


  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMsg.trim() || !user) return;
    await addDoc(collection(db, "messages"), {
      text: newMsg, uid: user.uid, userName: user.displayName || user.email,
      isAdmin, createdAt: serverTimestamp()
    });
    setNewMsg('');
  };

  const displayItems = items.filter(item => {
    const matchSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchCat = selectedCategory === 'Tất cả' || item.category === selectedCategory;
    let matchPrice = true;
    if (priceRange === 'low') matchPrice = item.price < 100000;
    else if (priceRange === 'mid') matchPrice = item.price >= 100000 && item.price <= 500000;
    else if (priceRange === 'high') matchPrice = item.price > 500000;

    return isAdmin ? (matchSearch && matchCat && matchPrice) : (matchSearch && matchCat && matchPrice && item.status !== 'hidden');
  }).sort((a, b) => {

    if (a.status === 'sold' && b.status !== 'sold') return 1;
    if (a.status !== 'sold' && b.status === 'sold') return -1;

    if (sortOrder === 'asc') return a.price - b.price;
    if (sortOrder === 'desc') return b.price - a.price;

    return 0;
  });

  return (
    <div className="min-vh-100">
      <style>{customStyles}</style>

{/* NAVBAR */}
      <nav className="navbar navbar-expand-lg navbar-dark sticky-top py-2 shadow-sm" style={{ backgroundColor: '#ff8c00' }}>
        <div className="container">
          <a className="navbar-brand fw-bold fs-3" href="/">THRIFTSTORE</a>
          <div className="d-flex align-items-center gap-3">
            <button className="btn btn-light rounded-pill" onClick={() => setShowPostModal(true)}>+ Đăng bán</button>
            
            <button className="btn btn-primary position-relative" onClick={() => setShowCartModal(true)}>
              <i className="bi bi-cart3 fs-4"></i>
              {cart.length > 0 && <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">{cart.length}</span>}
            </button>

            {user ? (
              <div className="dropdown">
                {/* Nút bấm hiển thị tên người dùng */}
                <button className="btn btn-outline-light rounded-pill dropdown-toggle" data-bs-toggle="dropdown">
                  {user.displayName || 'Tài khoản'}
                </button>

                {/* MENU THẢ XUỐNG - TẤT CẢ NẰM Ở ĐÂY */}
                <ul className="dropdown-menu dropdown-menu-end shadow border-0">
                  {isAdmin && (
                    <li>
                      <button className="dropdown-item fw-bold text-primary" onClick={() => setShowAdminPanel(!showAdminPanel)}>
                        <i className="bi bi-person-workspace me-2"></i>Quản lý Admin
                      </button>
                    </li>
                  )}
                  
                  {/* NÚT LỊCH SỬ ĐÃ ĐƯỢC ĐƯA VÀO ĐÚNG CHỖ */}
                  <li>
                    <button className="dropdown-item py-2" onClick={() => setShowOrderHistory(true)}>
                      <i className="bi bi-clock-history me-2 text-primary"></i>
                      Lịch sử {isAdmin ? 'bán hàng' : 'mua hàng'}
                    </button>
                  </li>

                  <li><hr className="dropdown-divider" /></li>
                  
                  <li>
                    <button className="dropdown-item text-danger" onClick={() => signOut(auth)}>
                      <i className="bi bi-box-arrow-right me-2"></i>Đăng xuất
                    </button>
                  </li>
                </ul>
              </div>
            ) : (
              <button className="btn btn-outline-light rounded-pill px-4" onClick={() => setShowAuthModal(true)}>
                Đăng nhập
              </button>
            )}
          </div>
        </div>
      </nav>

      <div className="container py-4">
       {/* TÌM KIẾM & BỘ LỌC CẬP NHẬT GIAO DIỆN (KHÔNG IN ĐẬM) */}
        <div className="row g-2 mb-4 align-items-center">
          {/* 1. Tìm kiếm */}
          <div className="col-md-4">
            <div className="input-group shadow-sm rounded-pill overflow-hidden">
              <span className="input-group-text bg-white border-0 ps-3">
                <i className="bi bi-search text-muted"></i>
              </span>
              <input 
                type="text" 
                className="form-control border-0" 
                placeholder="Tìm sản phẩm..." 
                value={searchTerm} 
                onChange={e => setSearchTerm(e.target.value)} 
              />
            </div>
          </div>

          {/* 2. Lọc Khoảng Giá */}
          <div className="col-md-2">
            <select 
              className="form-select rounded-pill shadow-sm border-0" 
              value={priceRange} 
              onChange={e => setPriceRange(e.target.value)}
              style={{ fontSize: '0.9rem', height: '42px' }}
            >
              <option value="all">Mọi mức giá</option>
              <option value="low">Dưới 100k</option>
              <option value="mid">100k - 500k</option>
              <option value="high">Trên 500k</option>
            </select>
          </div>

          {/* 3. Sắp xếp Tăng/Giảm (Đã bỏ fw-bold) */}
          <div className="col-md-3">
            <select 
              className="form-select rounded-pill shadow-sm border-0 text-dark" 
              value={sortOrder} 
              onChange={e => setSortOrder(e.target.value)}
              style={{ fontSize: '0.9rem', height: '42px', fontWeight: 'normal' }}
            >
              <option value="none">Sắp xếp theo giá</option>
              <option value="asc">Giá: Thấp đến Cao</option>
              <option value="desc">Giá: Cao đến Thấp</option>
            </select>
          </div>

          {/* 4. Danh mục thả xuống (Đã bỏ fw-bold) */}
          <div className="col-md-3">
            <select 
              className="form-select rounded-pill shadow-sm border-0"
              style={{ 
                fontSize: '0.9rem', 
                height: '42px', 
                fontWeight: 'normal',
                backgroundColor: selectedCategory !== 'Tất cả' ? 'var(--primary-color)' : 'white',
                color: selectedCategory !== 'Tất cả' ? 'white' : 'black'
              }}
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              <option value="Tất cả">Tất cả danh mục</option>
              {categoriesList.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        </div>

        {/* ADMIN PANEL */}
        {showAdminPanel && isAdmin && (
          <div className="card border-0 rounded-4 shadow-sm mb-5">
            <div className="card-header bg-dark text-white fw-bold">QUẢN TRỊ VIÊN - DANH SÁCH SẢN PHẨM</div>
            <div className="table-responsive p-3">
              <table className="table table-hover align-middle">
                <thead><tr><th>Ảnh</th><th>Tên</th><th>Giá</th><th>Độ mới</th><th>Thao tác</th></tr></thead>
                <tbody>
                  {items.map(i => (
                    <tr key={i.id}>
                      <td><img src={i.imageUrls?.[0]} width="50" height="50" className="rounded" alt="" /></td>
                      <td className="fw-bold small">{i.name}</td>
                      <td>{i.price?.toLocaleString()}đ</td>
                      <td>{i.condition}%</td>
                      <td>
                        <div className="btn-group btn-group-sm">
                          <button className="btn btn-outline-primary" onClick={() => setEditingProduct(i)}><i className="bi bi-pencil"></i> Sửa</button>
                          <button className="btn btn-outline-danger" onClick={() => window.confirm("Xóa sản phẩm?") && deleteDoc(doc(db, "products", i.id))}><i className="bi bi-trash"></i></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PRODUCT GRID */}
        <div className="row row-cols-2 row-cols-md-3 row-cols-lg-4 g-4">
          {displayItems.map(item => (
            <div className="col" key={item.id}>
              <div className="card h-100 product-card shadow-sm" onClick={() => setSelectedProduct(item)}>
                <div className="position-relative">
                  <img src={item.imageUrls?.[0]} className="card-img-top" style={{ height: '220px', objectFit: 'cover' }} alt="" />
                  {item.status === 'sold' && <div className="sold-overlay">ĐÃ BÁN</div>}
                  {/* Hiển thị Độ mới (Condition) ngay trên ảnh */}
                  <div className="position-absolute bottom-0 start-0 m-2">
                    <span className="badge bg-light text-dark rounded-pill shadow-sm border">Mới {item.condition}%</span>
                  </div>
                </div>
                <div className="card-body p-3">
                  <h6 className="card-title text-truncate mb-1 fw-bold">{item.name}</h6>
                  <p className="price-orange mb-0 fs-5">{item.price?.toLocaleString()}đ</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* MODAL ĐĂNG SẢN PHẨM */}
      {showPostModal && (
        <div className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1060 }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 rounded-4 shadow-lg">
              <div className="modal-header border-0"><h5 className="fw-bold">Đăng sản phẩm mới</h5><button className="btn-close" onClick={() => setShowPostModal(false)}></button></div>
              <form onSubmit={handlePost} className="modal-body pt-0">
                <div className="mb-2">
                  <label className="small fw-bold">Tên sản phẩm</label>
                  <input type="text" className="form-control rounded-3" required onChange={e => setPostForm({ ...postForm, name: e.target.value })} />
                </div>
                <div className="row g-2 mb-2">
                  <div className="col-6"><label className="small fw-bold">Giá (VNĐ)</label><input type="number" className="form-control rounded-3" required onChange={e => setPostForm({ ...postForm, price: e.target.value })} /></div>
                  <div className="col-6"><label className="small fw-bold">Danh mục</label>
                    <select className="form-select rounded-3" onChange={e => setPostForm({ ...postForm, cat: e.target.value })}>
                      {categoriesList.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
                {/* Dòng chọn Độ mới (Condition) bằng thanh trượt */}
                <div className="mb-2">
                  <label className="small fw-bold text-primary">Độ mới (Condition): {postForm.cond}%</label>
                  <input type="range" className="form-range" min="1" max="100" value={postForm.cond} onChange={e => setPostForm({ ...postForm, cond: e.target.value })} />
                </div>
                <div className="mb-2">
                  <label className="small fw-bold">Hình ảnh</label>
                  <input type="file" className="form-control rounded-3" accept="image/*" required onChange={handleFileChange} />
                </div>
                <div className="mb-3">
                  <label className="small fw-bold">Mô tả</label>
                  <textarea className="form-control rounded-3" rows="3" onChange={e => setPostForm({ ...postForm, desc: e.target.value })}></textarea>
                </div>
                <button className="btn btn-primary w-100 fw-bold py-2 rounded-pill">ĐĂNG BÁN NGAY</button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL SỬA SẢN PHẨM (ADMIN) */}
      {editingProduct && (
        <div className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1090 }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 rounded-4 shadow-lg">
              <div className="modal-header border-0"><h5 className="fw-bold text-primary">Chỉnh sửa thông tin</h5><button className="btn-close" onClick={() => setEditingProduct(null)}></button></div>
              <form onSubmit={handleUpdateProduct} className="modal-body pt-0">
                <label className="small fw-bold">Tên sp</label>
                <input type="text" className="form-control mb-2" value={editingProduct.name} onChange={e => setEditingProduct({ ...editingProduct, name: e.target.value })} />
                <label className="small fw-bold">Giá</label>
                <input type="number" className="form-control mb-2" value={editingProduct.price} onChange={e => setEditingProduct({ ...editingProduct, price: e.target.value })} />
                <label className="small fw-bold">Độ mới: {editingProduct.condition}%</label>
                <input type="range" className="form-range mb-2" min="1" max="100" value={editingProduct.condition} onChange={e => setEditingProduct({ ...editingProduct, condition: e.target.value })} />
                <label className="small fw-bold">Mô tả</label>
                <textarea className="form-control mb-2" value={editingProduct.description} onChange={e => setEditingProduct({ ...editingProduct, description: e.target.value })}></textarea>
                <label className="small fw-bold">Trạng thái</label>
                <select className="form-select mb-3" value={editingProduct.status} onChange={e => setEditingProduct({ ...editingProduct, status: e.target.value })}>
                  <option value="available">Sẵn có</option>
                  <option value="sold">Đã bán</option>
                </select>
                <button className="btn btn-primary w-100 rounded-pill fw-bold">LƯU CẬP NHẬT</button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GIỎ HÀNG */}
      {showCartModal && (
        <div className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1060 }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 rounded-4 overflow-hidden shadow-lg">
              <div className="row g-0">
                <div className="col-md-7 p-4 bg-white border-end">
                  <h5 className="fw-bold mb-4">Giỏ hàng của bạn ({cart.length})</h5>
                  <div className="overflow-auto" style={{ maxHeight: '350px' }}>
                    {cart.map((i, idx) => (
                      <div key={idx} className="d-flex align-items-center mb-3 bg-light p-2 rounded-3 border">
                        <img src={i.imageUrls?.[0]} className="rounded me-3 shadow-sm" style={{ width: '65px', height: '65px', objectFit: 'cover' }} alt="" />
                        <div className="flex-grow-1">
                          <div className="fw-bold small text-truncate" style={{ maxWidth: '180px' }}>{i.name}</div>
                          <div className="price-orange fw-bold">{i.price?.toLocaleString()}đ</div>
                        </div>
                        <button className="btn btn-sm text-danger" onClick={() => setCart(cart.filter((_, n) => n !== idx))}>
                          <i className="bi bi-trash fs-5"></i>
                        </button>
                      </div>
                    ))}
                  </div>
                  <hr />
                  <div className="d-flex justify-content-between align-items-center">
                    <span className="fw-bold">Tổng tiền:</span>
                    <span className="fs-4 fw-bold price-orange">{cart.reduce((s, i) => s + i.price, 0).toLocaleString()}đ</span>
                  </div>
                </div>
                <div className="col-md-5 p-4 bg-light">
                  <h5 className="fw-bold mb-4 text-center">Thông tin nhận hàng</h5>
                  <input type="text" className="form-control mb-2 rounded-3" placeholder="Họ và tên" required onChange={e => setCheckoutForm({ ...checkoutForm, name: e.target.value })} />
                  <input type="text" className="form-control mb-2 rounded-3" placeholder="Số điện thoại" required onChange={e => setCheckoutForm({ ...checkoutForm, phone: e.target.value })} />
                  <textarea className="form-control mb-4 rounded-3" placeholder="Địa chỉ giao hàng (Số nhà, tên đường...)" rows="3" required onChange={e => setCheckoutForm({ ...checkoutForm, address: e.target.value })}></textarea>
                  <button className="btn btn-success w-100 fw-bold py-2 rounded-pill shadow" onClick={handlePayment} disabled={cart.length === 0}>MUA NGAY</button>
                  <button className="btn btn-link btn-sm w-100 mt-2 text-muted text-decoration-none" onClick={() => setShowCartModal(false)}>Tiếp tục mua</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CHI TIẾT SẢN PHẨM */}
      {selectedProduct && (
        <div className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 1055 }}>
          <div className="modal-dialog modal-md modal-dialog-centered">
            <div className="modal-content border-0 rounded-4 overflow-hidden">
              <div className="position-relative">
                <img src={selectedProduct.imageUrls?.[0]} className="w-100" style={{ maxHeight: '400px', objectFit: 'contain', background: '#f8f9fa' }} alt="" />
                <button className="btn btn-light rounded-circle position-absolute top-0 end-0 m-3 shadow" onClick={() => setSelectedProduct(null)}><i className="bi bi-x-lg"></i></button>
              </div>
              <div className="p-4 bg-white text-center">
                <h4 className="fw-bold mb-1">{selectedProduct.name}</h4>
                <div className="mb-2"><span className="badge bg-info text-dark">Độ mới: {selectedProduct.condition}%</span></div>
                <h3 className="price-orange fw-bold mb-3">{selectedProduct.price?.toLocaleString()}đ</h3>
                <div className="bg-light p-3 rounded-3 mb-4"><p className="mb-0 text-muted small">{selectedProduct.description || "Hàng đẹp cho sinh viên."}</p></div>
                <button className="btn btn-primary w-100 py-3 fw-bold rounded-pill shadow-lg"
                  onClick={() => { addToCart(selectedProduct); setSelectedProduct(null); }}
                  disabled={selectedProduct.status === 'sold'}>
                  {selectedProduct.status === 'sold' ? 'HẾT HÀNG' : 'THÊM VÀO GIỎ'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* NÚT CHAT BUBBLE */}
      <button className="btn btn-primary rounded-circle shadow-lg position-fixed bottom-0 end-0 m-4 p-0 d-flex align-items-center justify-content-center"
        style={{ width: '60px', height: '60px', zIndex: 1000 }} onClick={() => setShowChat(!showChat)}>
        <i className={`bi ${showChat ? 'bi-x-lg' : 'bi-chat-dots-fill'} fs-3`}></i>
      </button>

      {/* CỬA SỔ CHAT */}
      {showChat && (
        <div className="chat-window position-fixed bottom-0 end-0 m-4 mb-5 shadow-lg d-flex flex-column bg-white overflow-hidden border" style={{ zIndex: 1000 }}>
          <div className="bg-primary p-3 text-white fw-bold d-flex justify-content-between">
            <span>Cộng đồng</span>
          </div>
          <div className="flex-grow-1 p-3 d-flex flex-column gap-2 overflow-auto bg-light">
            {chatMessages.map(m => (
              <div key={m.id} className={`d-flex flex-column ${m.uid === user?.uid ? 'align-items-end' : 'align-items-start'}`}>
                <small className="text-muted px-2" style={{ fontSize: '0.7rem' }}>{m.userName} {m.isAdmin && '⭐'}</small>
                <div className={`msg-item ${m.uid === user?.uid ? 'msg-mine' : 'msg-theirs'}`}>{m.text}</div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <form onSubmit={handleSendMessage} className="p-2 bg-white border-top d-flex gap-2">
            <input type="text" className="form-control rounded-pill border-0 bg-light" placeholder="Nhắn gì đó..."
              value={newMsg} onChange={e => setNewMsg(e.target.value)} onClick={() => !user && setShowAuthModal(true)} />
            <button className="btn btn-primary rounded-circle"><i className="bi bi-send-fill"></i></button>
          </form>
        </div>
      )}

      {/* MODAL ĐĂNG NHẬP / ĐĂNG KÝ */}
      {showAuthModal && (
        <div className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1100 }}>
          <div className="modal-dialog modal-dialog-centered modal-sm">
            <div className="modal-content border-0 rounded-4 shadow-lg">
              <div className="modal-header border-0 pb-0"><button className="btn-close" onClick={() => setShowAuthModal(false)}></button></div>
              <form onSubmit={handleAuth} className="modal-body">
                <h4 className="fw-bold mb-4 text-center">{isRegistering ? 'Tạo tài khoản' : 'Chào mừng trở lại'}</h4>
                {isRegistering && <input type="text" className="form-control mb-2 rounded-pill" placeholder="Họ tên" required onChange={e => setAuthForm({ ...authForm, name: e.target.value })} />}
                <input type="email" className="form-control mb-2 rounded-pill" placeholder="Email" required onChange={e => setAuthForm({ ...authForm, email: e.target.value })} />
                <input type="password" className="form-control mb-3 rounded-pill" placeholder="Mật khẩu" required onChange={e => setAuthForm({ ...authForm, password: e.target.value })} />
                <button className="btn btn-primary w-100 fw-bold rounded-pill py-2 mb-3 shadow">{isRegistering ? 'ĐĂNG KÝ' : 'ĐĂNG NHẬP'}</button>
                <div className="text-center small">
                  {isRegistering ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}
                  <span className="text-primary fw-bold cursor-pointer ms-1" onClick={() => setIsRegistering(!isRegistering)}>
                    {isRegistering ? 'Đăng nhập' : 'Đăng ký ngay'}
                  </span>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      {/* MODAL LỊCH SỬ MUA/BÁN HÀNG */}
      {showOrderHistory && (
        <div className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1070 }}>
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content border-0 rounded-4 shadow-lg">
              <div className="modal-header bg-light border-0">
                <h5 className="fw-bold m-0 text-primary">
                  <i className="bi bi-receipt"></i> {isAdmin ? 'QUẢN LÝ ĐƠN HÀNG (ADMIN)' : 'LỊCH SỬ MUA HÀNG'}
                </h5>
                <button className="btn-close" onClick={() => setShowOrderHistory(false)}></button>
              </div>
              <div className="modal-body p-4">
                {orders.length === 0 ? (
                  <div className="text-center py-5">
                    <i className="bi bi-bag-x fs-1 text-muted"></i>
                    <p className="mt-2">Chưa có đơn hàng nào.</p>
                  </div>
                ) : (
                  orders.map(order => (
                    <div key={order.id} className="card mb-4 border-0 shadow-sm rounded-3 overflow-hidden">
                      <div className="card-header bg-white border-bottom py-2 d-flex justify-content-between align-items-center">
                        <span className="small text-muted">Mã đơn: #{order.id.slice(0, 8)}</span>
                        <span className="badge bg-success">Đã hoàn thành</span>
                      </div>
                      <div className="card-body">
                        {/* Thông tin người mua (Admin thấy hết) */}
                        <div className="row mb-3 bg-light p-2 rounded mx-0">
                          <div className="col-md-6 border-end">
                            <h6 className="fw-bold small text-primary mb-1">Thông tin nhận hàng:</h6>
                            <p className="mb-0 small"><strong>Tên:</strong> {order.buyerName}</p>
                            <p className="mb-0 small"><strong>SĐT:</strong> {order.buyerPhone}</p>
                          </div>
                          <div className="col-md-6">
                            <h6 className="fw-bold small text-primary mb-1">Địa chỉ:</h6>
                            <p className="mb-0 small">{order.buyerAddress}</p>
                          </div>
                        </div>

                        {/* Thông tin sản phẩm */}
                        <h6 className="fw-bold small mb-2">Sản phẩm:</h6>
                        {order.items?.map((item, idx) => (
                          <div key={idx} className="d-flex align-items-center mb-2 p-2 border-bottom border-light">
                            <img src={item.imageUrl} width="40" height="40" className="rounded me-3 shadow-sm" style={{ objectFit: 'cover' }} alt="" />
                            <div className="flex-grow-1">
                              <div className="fw-bold small">{item.name}</div>
                              <div className="price-orange small">{item.price?.toLocaleString()}đ</div>
                            </div>
                          </div>
                        ))}
                        <div className="text-end mt-2">
                          <span className="text-muted small">Tổng cộng: </span>
                          <span className="fw-bold text-danger fs-5">{order.totalPrice?.toLocaleString()}đ</span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;