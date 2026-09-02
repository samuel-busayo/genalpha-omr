export const en = {
  common: {
    confirm: 'Confirm',
    cancel: 'Cancel',
    save: 'Save',
    delete: 'Delete',
    loading: 'Loading...',
    retry: 'Try Again',
    error: 'Error',
    success: 'Success',
    offline: 'Offline Mode',
    ok: 'OK',
  },
  auth: {
    // Login screen
    title: 'Examiner Portal',
    subtitle: 'Sign in with your institutional credentials.',
    loginModeTeacher: 'Teacher Login',
    loginModeMarker: 'Shared Marker',

    // Fields
    email: 'Email Address',
    emailPlaceholder: 'teacher@school.edu',
    sharedEmail: 'Shared Email',
    sharedEmailPlaceholder: 'shared@school.edu',
    password: 'Password',
    passwordPlaceholder: '••••••••',
    rememberMe: 'Remember me',
    forgotPassword: 'Forgot password?',

    // Marker modal
    markerModalTitle: 'Marker Identity',
    markerModalDesc: 'Enter your name and optional marker ID to identify your session.',
    markerNameLabel: 'Your Name',
    markerNamePlaceholder: 'e.g. Samuel Babatunde',
    markerIdLabel: 'Marker ID (Optional)',
    markerIdPlaceholder: 'e.g. MRK-001',

    // Buttons
    signIn: 'Sign In',
    signingIn: 'Signing in...',
    biometricSignIn: 'Sign in with Biometrics',
    continueBtn: 'Continue',

    // Footer
    support: 'Need support or system access?',
    contactAdmin: 'Contact IT Administrator',

    // Errors
    errors: {
      required: 'This field is required',
      invalidEmail: 'Enter a valid email address',
      invalidPassword: 'Password must be at least 8 characters',
      invalidCredentials: 'Invalid email or password. Please try again.',
      networkError: 'Network error. Please check your connection.',
      sessionExpired: 'Your session has expired. Please sign in again.',
      serverError: 'Server error. Please try again later.',
      deviceNotRegistered: 'This device is not registered. Please contact your administrator.',
      biometricFailed: 'Biometric authentication failed. Please use your password.',
      biometricNotEnrolled: 'No biometric credentials enrolled. Please set up biometrics in device settings.',
      unknown: 'An unexpected error occurred. Please try again.',
    },
  },
  forgotPassword: {
    title: 'Reset Password',
    subtitle: "Enter your email and we'll send you a reset link.",
    sendLink: 'Send Reset Link',
    sending: 'Sending...',
    successTitle: 'Check your email',
    backToSignIn: 'Back to Sign In',
  },
  resetPassword: {
    title: 'Create New Password',
    subtitle: 'Your password must be at least 8 characters.',
    newPassword: 'New Password',
    confirmPassword: 'Confirm Password',
    reset: 'Reset Password',
    resetting: 'Resetting...',
    successTitle: 'Password Reset Successful',
    successDesc: 'Your password has been updated. You can now sign in.',
    signIn: 'Sign In',
  },
  session: {
    expired: 'Your session has expired. Please sign in again.',
    restored: 'Session restored.',
    offlineCapable: 'You can continue working offline. Changes will sync when connected.',
  },
  device: {
    initialising: 'Initialising device...',
    registered: 'Device registered.',
    registrationFailed: 'Device registration failed. Will retry on next login.',
    trustFailed: 'Device trust verification failed. Please restart the app.',
  },
  biometric: {
    prompt: 'Sign in to GenAlpha OMR',
    failed: 'Biometric authentication failed. Please use your password.',
    notEnrolled: 'Biometric authentication is not set up on this device.',
    notAvailable: 'Biometric authentication is not available on this device.',
    enabledSuccess: 'Biometric login enabled.',
    disabledSuccess: 'Biometric login disabled.',
  },
  permission: {
    cameraTitle: 'Camera Access Required',
    cameraDesc: 'Camera permission is required to scan OMR answer sheets.',
    mediaLibraryTitle: 'Storage Access Required',
    mediaLibraryDesc: 'Storage permission is required to save scan results.',
    notificationsTitle: 'Notifications',
    notificationsDesc: 'Enable notifications to receive sync and marking alerts.',
    grantPermission: 'Grant Permission',
    openSettings: 'Open Settings',
  },
  connectivity: {
    offline: '⚠ You are offline. Some features are unavailable.',
    weak: 'Weak connection detected. Some operations may be slow.',
    roaming: 'You are on a roaming connection. Data charges may apply.',
    restored: 'Connection restored.',
  },
  dashboard: {
    title: 'Dashboard',
    welcome: 'Welcome back, {name}',
    activePackages: 'Active packages',
    scannedSheets: 'Scanned Sheets',
    pendingUpload: 'Pending Upload',
  },
  scanner: {
    title: 'OMR Scanner',
    cameraStandby: 'Camera Scanner Standby',
  },
  sync: {
    title: 'Sync Center',
    subtitle: 'Upload offline exams and check connection statistics',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Manage your examiner session and preferences',
    profile: 'Examiner Profile',
    institution: 'Institution',
    session: 'Session',
    device: 'Device',
    connectivity: 'Connectivity',
    biometric: 'Biometric Login',
    biometricDesc: 'Use fingerprint or Face ID to sign in',
    signOut: 'Sign Out',
    signingOut: 'Signing out...',
    signOutDescription: 'Logging out clears cached tokens, local sessions, and reverts theme branding colors back to GenAlpha brand defaults.',
  },
};

export type TranslationKeys = typeof en;
