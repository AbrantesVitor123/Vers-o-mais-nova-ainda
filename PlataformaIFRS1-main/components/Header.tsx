import React from 'react';

type HeaderProps = {
  logo?: string;
};

const Header: React.FC<HeaderProps> = ({ logo }) => {
  return (
    <header className="flex items-center justify-between px-6 py-3 bg-white shadow">
      <div className="flex items-center space-x-3">
        {logo && <img src={logo} alt="Logo" className="h-8" />}
        <h1 className="text-lg font-semibold text-slate-800">
          Plataforma Diagnóstico IFRS
        </h1>
      </div>
    </header>
  );
};

export default Header;
export { Header };
