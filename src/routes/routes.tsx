import AnalyticsAdmin from 'views/admin/analytics';
import { Icon } from '@chakra-ui/react';
import { MdHome, MdInventory, MdCampaign, MdBarChart, MdPeople, MdPointOfSale, MdManageAccounts } from 'react-icons/md';
import Clients from 'views/admin/client';
import Users from 'views/admin/user';

// Order Imports
import Orders from 'views/admin/order';
import DetailsOrder from 'views/admin/order/details';
import NewAdminOrder from 'views/admin/order/new';
import EditOrder from 'views/admin/order/edit';

// Sponsor Imports
import SponsorsAdmin from 'views/admin/sponsor';
import SponsorForm from 'views/admin/sponsor/form';
import Billing from 'views/admin/sponsor/Billing';
import BusinessCategoriesPage from 'views/admin/sponsor/categories';

// Product Imports
import Product from 'views/admin/product';
import NewProduct from 'views/admin/product/new';
import EditProduct from 'views/admin/product/edit';

// Dashboard Imports
import Dashboard from 'views/admin/dashboard';
import Closings from 'views/admin/closing';
import Balance from 'views/admin/order/balance';

// Auth Imports
import SignInCentered from 'views/auth/signIn';
import SignUpCentered from 'views/auth/signUp';

// Public Imports
import Home from 'views/public/Home';
import CustomerData from 'views/public/CustomerData';
import CustomerInfo from 'views/public/CustomerInfo';
import PublicProducts from 'views/public/Products';
import VirtualMall, { MallOrderEditor } from 'views/public/VirtualMall';

const routes: RoutesType[] = [
  {
    name: 'Colaboradores',
    layout: '/admin',
    path: '/user/index',
    icon: <Icon as={MdManageAccounts} width="20px" height="20px" />,
    component: Users,
    roles: ['admin'],
  },
  {
    name: 'Clientes',
    layout: '/admin',
    path: '/client/index',
    icon: <Icon as={MdPeople} width="20px" height="20px" />,
    component: Clients,
    roles: ['admin'],
  },
  {
    name: 'Inicio',
    layout: '',
    path: '/',
    component: Home,
    secondary: true,
  },
  {
    name: 'Datos del cliente',
    layout: '/customer',
    path: '/data',
    component: CustomerData,
    secondary: true,
  },
  {
    name: 'Información del cliente',
    layout: '/customer',
    path: '/info',
    component: CustomerInfo,
    secondary: true,
  },
  {
    name: 'Productos',
    layout: '/customer',
    path: '/products',
    component: PublicProducts,
    secondary: true,
  },


  {
    name: 'Centro comercial virtual',
    layout: '/mall',
    path: '',
    component: VirtualMall,
    secondary: true,
  },

  {
    name: 'Pedidos',
    layout: '/admin',
    path: '/order/index/:search?',
    icon: <Icon as={MdHome} width="20px" height="20px" />,
    component: Orders,
  },
  {
    name: 'Detalles del Pedido',
    layout: '/admin',
    path: '/order/details/:id',
    component: DetailsOrder,
    secondary: true,
  },
  {
    name: 'Nuevo Pedido',
    layout: '/admin',
    path: '/order/new',
    component: NewAdminOrder,
    secondary: true,
  },
  {
    name: 'Actualizar Pedido',
    layout: '/admin',
    path: '/order/edit/:id',
    component: EditOrder,
    secondary: true,
  },
  {
    name: 'Balance semanal',
    layout: '/admin',
    path: '/order/balance',
    component: () => <Balance />,
    secondary: true,
    roles: ['admin', 'colaborador'],
  },
  {
    name: 'Finanzas',
    layout: '/admin',
    path: '/closing/index',
    icon: <Icon as={MdPointOfSale} width="20px" height="20px" />,
    component: Closings,
    roles: ['admin', 'colaborador'],
  },

  { name: 'Visitas y clics', layout: '/admin', path: '/analytics/index', icon: <Icon as={MdBarChart} width="20px" height="20px" />, component: AnalyticsAdmin, roles: ['admin'] },
  {
    name: 'Patrocinadores',
    layout: '/admin',
    path: '/sponsor/index',
    icon: <Icon as={MdCampaign} width="20px" height="20px" />,
    component: SponsorsAdmin,
    roles: ['admin'],
  },
  {
    name: 'Nuevo Patrocinador',
    layout: '/admin',
    path: '/sponsor/new',
    fullLayout: true,
    component: SponsorForm,
    secondary: true,
    roles: ['admin'],
  },
  {
    name: 'Editar Patrocinador',
    layout: '/admin',
    path: '/sponsor/edit/:id',
    fullLayout: true,
    component: SponsorForm,
    secondary: true,
    roles: ['admin'],
  },
  { name: 'Cobros de comercios', layout: '/admin', path: '/sponsor/cobros', component: Billing, secondary: true, fullLayout: true, roles: ['admin'] },
  { name: 'Orden de la vista pública', layout: '/admin', path: '/sponsor/order', component: MallOrderEditor, secondary: true, fullLayout: true, roles: ['admin'] },
  { name: 'Categorías de comercios', layout: '/admin', path: '/sponsor/categories', component: BusinessCategoriesPage, secondary: true, fullLayout: true, roles: ['admin'] },
  // PRODUCTS
  {
    name: 'Productos',
    layout: '/admin',
    path: '/product/index/:search?',
    icon: <Icon as={MdInventory} width="20px" height="20px" />,
    component: Product,
  },
  {
    name: 'Nuevo Producto',
    layout: '/admin',
    path: '/product/new',
    component: NewProduct,
    secondary: true,
  },
  {
    name: 'Editar Producto',
    layout: '/admin',
    path: '/product/edit/:id',
    component: EditProduct,
    secondary: true,
  },
  {
    name: 'Dashboard',
    layout: '/admin',
    path: '/dashboard/index',
    component: Dashboard,
    secondary: true,
    fullLayout: true,
  },
  {
    name: 'Salir',
    layout: '/auth',
    path: '/sign-in',
    component: SignInCentered,
  },
  {
    name: 'Sign Up',
    layout: '/auth',
    path: '/sign-up',
    component: SignUpCentered,
  },
];

export default routes;
