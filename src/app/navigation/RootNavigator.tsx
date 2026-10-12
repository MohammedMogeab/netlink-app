import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';
import { useSession } from '../../shared/store/session';
import { FloatingTabBar } from './FloatingTabBar';
import type {
  AuthStackParamList,
  CustomerTabParamList,
  RootStackParamList,
  SupplierTabParamList,
} from './types';

import { SplashScreen } from '../../features/auth/SplashScreen';
import { OnboardingScreen } from '../../features/auth/OnboardingScreen';
import { SignInScreen } from '../../features/auth/SignInScreen';
import { SignUpScreen } from '../../features/auth/SignUpScreen';
import { RoleSelectScreen } from '../../features/auth/RoleSelectScreen';
import { OtpVerifyScreen } from '../../features/auth/OtpVerifyScreen';
import { ForgotPasswordScreen } from '../../features/auth/ForgotPasswordScreen';
import { ResetPasswordScreen } from '../../features/auth/ResetPasswordScreen';

import { HomeScreen } from '../../features/home/HomeScreen';
import { ConnectScreen } from '../../features/connect/ConnectScreen';
import { ActivityScreen } from '../../features/activity/ActivityScreen';
import { TransactionsScreen } from '../../features/activity/TransactionsScreen';
import { TransactionDetailScreen } from '../../features/activity/TransactionDetailScreen';
import { ProfileScreen } from '../../features/profile/ProfileScreen';
import { SettingsScreen } from '../../features/profile/SettingsScreen';
import { EditProfileScreen } from '../../features/profile/EditProfileScreen';
import { MyDevicesScreen } from '../../features/profile/MyDevicesScreen';
import { NotificationsScreen } from '../../features/profile/NotificationsScreen';
import { LegalScreen } from '../../features/profile/LegalScreen';
import { PackagesScreen } from '../../features/packages/PackagesScreen';
import { PackageDetailScreen } from '../../features/packages/PackageDetailScreen';
import { CustomPackageScreen } from '../../features/packages/CustomPackageScreen';
import { CheckoutScreen } from '../../features/checkout/CheckoutScreen';
import { PaymentProcessingScreen } from '../../features/checkout/PaymentProcessingScreen';
import { PurchaseSuccessScreen } from '../../features/checkout/PurchaseSuccessScreen';
import { AccessCodeScreen } from '../../features/voucher/AccessCodeScreen';
import { MyCodesScreen } from '../../features/voucher/MyCodesScreen';
import { AddCodeScreen } from '../../features/voucher/AddCodeScreen';
import { HowToConnectScreen } from '../../features/voucher/HowToConnectScreen';
import { SupportScreen } from '../../features/support/SupportScreen';
import { ContactSupportScreen } from '../../features/support/ContactSupportScreen';

import { SupplierDashboardScreen } from '../../features/supplier/SupplierDashboardScreen';
import { SendVoucherScreen } from '../../features/supplier/SendVoucherScreen';
import { SupplierWalletScreen } from '../../features/supplier/SupplierWalletScreen';
import { BuyInventoryScreen } from '../../features/supplier/BuyInventoryScreen';
import { TopUpWalletScreen } from '../../features/supplier/TopUpWalletScreen';
import { SalesHistoryScreen } from '../../features/supplier/SalesHistoryScreen';
import { SupplierCustomersScreen } from '../../features/supplier/SupplierCustomersScreen';
import { SupplierReportsScreen } from '../../features/supplier/SupplierReportsScreen';
import { SupplierContactsScreen } from '../../features/supplier/SupplierContactsScreen';

const RootStack = createNativeStackNavigator<RootStackParamList>();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const CustomerTab = createBottomTabNavigator<CustomerTabParamList>();
const SupplierTab = createBottomTabNavigator<SupplierTabParamList>();

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={{ headerShown: false }}>
      <AuthStack.Screen name="SignIn" component={SignInScreen} />
      <AuthStack.Screen name="Onboarding" component={OnboardingScreen} />
      <AuthStack.Screen name="RoleSelect" component={RoleSelectScreen} />
      <AuthStack.Screen name="SignUp" component={SignUpScreen} />
      <AuthStack.Screen name="OtpVerify" component={OtpVerifyScreen} />
      <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <AuthStack.Screen name="ResetPassword" component={ResetPasswordScreen} />
    </AuthStack.Navigator>
  );
}

function CustomerTabs() {
  const { t } = useTranslation();
  return (
    <CustomerTab.Navigator
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <FloatingTabBar {...props} />}
    >
      <CustomerTab.Screen name="Home" component={HomeScreen} options={{ title: t('home.tab') }} />
      <CustomerTab.Screen name="Connect" component={ConnectScreen} options={{ title: t('connect.title') }} />
      <CustomerTab.Screen name="Activity" component={ActivityScreen} options={{ title: t('activity.tab') }} />
      <CustomerTab.Screen name="Profile" component={ProfileScreen} options={{ title: t('profile.title') }} />
    </CustomerTab.Navigator>
  );
}

function SupplierTabs() {
  const { t } = useTranslation();
  return (
    <SupplierTab.Navigator
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <FloatingTabBar {...props} />}
    >
      <SupplierTab.Screen name="Dashboard" component={SupplierDashboardScreen} options={{ title: t('supplier.dashboard') }} />
      <SupplierTab.Screen name="Sell" component={SendVoucherScreen} options={{ title: t('supplier.sell') }} />
      <SupplierTab.Screen name="Wallet" component={SupplierWalletScreen} options={{ title: t('supplier.wallet') }} />
      <SupplierTab.Screen name="Profile" component={ProfileScreen} options={{ title: t('profile.title') }} />
    </SupplierTab.Navigator>
  );
}

export function RootNavigator() {
  const user = useSession((s) => s.user);

  return (
    <RootStack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      {user == null ? (
        <>
          <RootStack.Screen name="Splash" component={SplashScreen} />
          <RootStack.Screen name="Auth" component={AuthNavigator} />
        </>
      ) : (
        <>
          {user.role === 'supplier' ? (
            <RootStack.Screen name="SupplierTabs" component={SupplierTabs} />
          ) : (
            <RootStack.Screen name="CustomerTabs" component={CustomerTabs} />
          )}

          <RootStack.Screen name="Packages" component={PackagesScreen} />
          <RootStack.Screen name="PackageDetail" component={PackageDetailScreen} />
          <RootStack.Screen
            name="CustomPackage"
            component={CustomPackageScreen}
            // Transparent so the sheet can sit over the page it came from.
            options={{ presentation: 'transparentModal', animation: 'slide_from_bottom' }}
          />
          <RootStack.Screen name="Checkout" component={CheckoutScreen} />
          <RootStack.Screen
            name="PaymentProcessing"
            component={PaymentProcessingScreen}
            options={{ gestureEnabled: false }}
          />
          <RootStack.Screen
            name="PurchaseSuccess"
            component={PurchaseSuccessScreen}
            options={{ gestureEnabled: false, animation: 'fade' }}
          />
          <RootStack.Screen name="AccessCode" component={AccessCodeScreen} />
          <RootStack.Screen name="MyCodes" component={MyCodesScreen} />
          <RootStack.Screen name="AddCode" component={AddCodeScreen} />
          <RootStack.Screen name="HowToConnect" component={HowToConnectScreen} />
          <RootStack.Screen name="Transactions" component={TransactionsScreen} />
          <RootStack.Screen name="TransactionDetail" component={TransactionDetailScreen} />
          <RootStack.Screen name="Settings" component={SettingsScreen} />
          <RootStack.Screen name="EditProfile" component={EditProfileScreen} />
          <RootStack.Screen name="MyDevices" component={MyDevicesScreen} />
          <RootStack.Screen name="Notifications" component={NotificationsScreen} />
          <RootStack.Screen name="Legal" component={LegalScreen} />
          <RootStack.Screen name="ContactSupport" component={ContactSupportScreen} />
          <RootStack.Screen name="Support" component={SupportScreen} />
          <RootStack.Screen name="SendVoucher" component={SendVoucherScreen} />
          <RootStack.Screen name="BuyInventory" component={BuyInventoryScreen} />
          <RootStack.Screen name="TopUpWallet" component={TopUpWalletScreen} />
          <RootStack.Screen name="SalesHistory" component={SalesHistoryScreen} />
          <RootStack.Screen name="SupplierCustomers" component={SupplierCustomersScreen} />
          <RootStack.Screen name="SupplierReports" component={SupplierReportsScreen} />
          <RootStack.Screen name="SupplierContacts" component={SupplierContactsScreen} />
        </>
      )}
    </RootStack.Navigator>
  );
}
