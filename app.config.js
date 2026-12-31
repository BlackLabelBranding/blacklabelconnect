module.exports = ({config}) => {
  const live=process.env.EXPO_PUBLIC_TERMINAL_LIVE==='1';
  if(live && process.env.EXPO_PUBLIC_TERMINAL_SANDBOX==='1')throw Error('Ambiguous Terminal mode');
  if(!live && process.env.EXPO_PUBLIC_TERMINAL_SANDBOX !== '1') return config;
  return {...config, plugins:[...(config.plugins || []), ['@stripe/stripe-terminal-react-native',{
    locationWhenInUsePermission:'Black Label Connect uses your location while accepting in-person payments.'
  }]], ios:{...config.ios, entitlements:{...config.ios?.entitlements,
    'com.apple.developer.proximity-reader.payment.acceptance':true
  }}};
};
