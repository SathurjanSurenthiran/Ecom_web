import { useState, useEffect, useRef } from 'react';

const LazyImage = ({
  src,
  alt,
  className = '',
  wrapperClassName = '',
  rootMargin = '150px',
  threshold = 0.01,
  ...props
}) => {
  const [isIntersecting, setIsIntersecting] = useState(() => {
    return typeof window === 'undefined' || !window.IntersectionObserver;
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.IntersectionObserver) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsIntersecting(true);
            observer.disconnect(); // Disconnect once it is loaded/intersecting
          }
        });
      },
      {
        rootMargin,
        threshold,
      }
    );

    const currentRef = containerRef.current;
    if (currentRef) {
      observer.observe(currentRef);
    }

    return () => {
      if (currentRef && observer) {
        observer.unobserve(currentRef);
      }
    };
  }, [rootMargin, threshold]);

  const handleLoad = () => {
    setIsLoaded(true);
  };

  const handleError = () => {
    setHasError(true);
    setIsLoaded(true); // Stop showing skeleton in error state
  };

  // Fallback image url if source fails
  const imageSrc = hasError
    ? 'https://via.placeholder.com/300?text=Image+Not+Found'
    : src;

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden w-full h-full bg-zinc-100 ${wrapperClassName}`}
    >
      {/* Loading Skeleton */}
      {!isLoaded && (
        <div className="absolute inset-0 w-full h-full animate-pulse bg-zinc-200" />
      )}

      {/* Actual Image */}
      {isIntersecting && (
        <img
          src={imageSrc}
          alt={alt}
          onLoad={handleLoad}
          onError={handleError}
          className={`transition-opacity duration-500 ease-in-out ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          } ${className}`}
          {...props}
        />
      )}
    </div>
  );
};

export default LazyImage;
