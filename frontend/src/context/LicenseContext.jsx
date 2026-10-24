import React, { createContext, useContext, useState } from 'react';

const LicenseContext = createContext();

export const LicenseProvider = ({ children }) => {
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const triggerLicenseRefresh = () => {
    setRefreshTrigger(prev => prev + 1);
  };

  return (
    <LicenseContext.Provider value={{ refreshTrigger, triggerLicenseRefresh }}>
      {children}
    </LicenseContext.Provider>
  );
};

export const useLicenseRefresh = () => {
  const context = useContext(LicenseContext);
  if (!context) {
    throw new Error('useLicenseRefresh must be used within LicenseProvider');
  }
  return context;
};