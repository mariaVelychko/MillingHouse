import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Catalog from './pages/Catalog.jsx';
import Search from './pages/Search.jsx';
import Product from './pages/Product.jsx';
import Work from './pages/Work.jsx';
import About from './pages/About.jsx';
import Gallery from './pages/Gallery.jsx';
import Contacts from './pages/Contacts.jsx';
import Cart from './pages/Cart.jsx';
import Checkout from './pages/Checkout.jsx';
import OrderDone from './pages/OrderDone.jsx';
import NotFound from './pages/NotFound.jsx';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import AdminOrders from './pages/admin/AdminOrders.jsx';
import AdminInquiries from './pages/admin/AdminInquiries.jsx';
import AdminProducts from './pages/admin/AdminProducts.jsx';
import AdminProductForm from './pages/admin/AdminProductForm.jsx';

function OldWorkLink() {
  const { slug } = useParams();
  return <Navigate to={'/gallery/' + encodeURIComponent(slug)} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="admin" element={<AdminLayout />}>
        <Route index element={<Navigate to="orders" replace />} />
        <Route path="orders" element={<AdminOrders />} />
        <Route path="inquiries" element={<AdminInquiries />} />
        <Route path="products" element={<AdminProducts />} />
        <Route path="products/new" element={<AdminProductForm />} />
        <Route path="products/:id" element={<AdminProductForm />} />
      </Route>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="catalog" element={<Catalog />} />
        <Route path="search" element={<Search />} />
        <Route path="product/:slug" element={<Product />} />
        <Route path="gallery" element={<Gallery />} />
        <Route path="gallery/:slug" element={<Work />} />
        {/* старі адреси портфоліо тепер ведуть у галерею */}
        <Route path="portfolio" element={<Navigate to="/gallery" replace />} />
        <Route path="portfolio/:slug" element={<OldWorkLink />} />
        <Route path="about" element={<About />} />
        <Route path="contacts" element={<Contacts />} />
        <Route path="cart" element={<Cart />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="order/:number" element={<OrderDone />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
