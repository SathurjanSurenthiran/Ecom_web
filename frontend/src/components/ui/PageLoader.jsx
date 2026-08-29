import { useEffect, useState } from 'react';

const PageLoader = () => {
  const [show, setShow] = useState(false);

  useEffect(() => {
    // Prevent flickering on very fast connections by delaying the loader slightly (e.g. 200ms)
    const timer = setTimeout(() => {
      setShow(true);
    }, 200);

    return () => clearTimeout(timer);
  }, []);

  if (!show) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#fcfbfe]/80 backdrop-blur-md transition-all duration-300">
      <div className="flex flex-col items-center space-y-4">
        {/* Sleek Minimalist Ring Loader */}
        <div className="relative w-12 h-12">
          <div className="absolute inset-0 rounded-full border-[3px] border-zinc-100"></div>
          <div className="absolute inset-0 rounded-full border-[3px] border-t-black border-r-transparent border-b-transparent border-l-transparent animate-spin"></div>
        </div>
        
        {/* Subtle Text */}
        <p className="text-xs uppercase tracking-widest text-zinc-400 font-semibold animate-pulse">
          Loading
        </p>
      </div>
    </div>
  );
};

export default PageLoader;
