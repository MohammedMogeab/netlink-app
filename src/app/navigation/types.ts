import type { NavigatorScreenParams } from '@react-navigation/native';
import type { Package, Transaction } from '../../types';

export type AuthStackParamList = {
  Onboarding: undefined;
  SignIn: undefined;
  RoleSelect: undefined;
  SignUp: undefined;
  /** `challengeId` is issued by register, login-on-a-new-device, or reset. */
  OtpVerify: { phone: string; challengeId: string; purpose?: 'auth' | 'reset' };
  ForgotPassword: undefined;
  ResetPassword: { phone: string; challengeId: string };
};

export type CustomerTabParamList = {
  Home: undefined;
  Connect: undefined;
  Activity: undefined;
  Profile: undefined;
};

export type SupplierTabParamList = {
  Dashboard: undefined;
  Sell: undefined;
  Wallet: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  Splash: undefined;
  Auth: NavigatorScreenParams<AuthStackParamList>;
  CustomerTabs: NavigatorScreenParams<CustomerTabParamList>;
  SupplierTabs: NavigatorScreenParams<SupplierTabParamList>;
  Packages: undefined;
  PackageDetail: { pkg: Package };
  CustomPackage: undefined;
  /** `quoteId` is present for a custom package; the server priced it. */
  Checkout: { pkg: Package; quoteId?: string };
  PaymentProcessing: { pkg: Package; methodId: string; orderId: string };
  PurchaseSuccess: { pkg: Package; orderId: string };
  AccessCode: undefined;
  /** Every code on the account, including ones bought for other people. */
  MyCodes: undefined;
  /** Claiming a code somebody else bought: a supplier voucher, or a gift. */
  AddCode: undefined;
  HowToConnect: undefined;
  Transactions: undefined;
  TransactionDetail: { tx: Transaction };
  Settings: undefined;
  EditProfile: undefined;
  MyDevices: undefined;
  Notifications: undefined;
  Legal: { doc: 'privacy' | 'terms' };
  ContactSupport: undefined;
  Support: undefined;
  SendVoucher: undefined;
  BuyInventory: undefined;
  TopUpWallet: undefined;
  SalesHistory: undefined;
  SupplierCustomers: undefined;
  SupplierReports: undefined;
  SupplierContacts: undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
