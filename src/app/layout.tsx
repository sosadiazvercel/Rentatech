import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import Script from 'next/script';
import { SiteHeader } from '@/components/site-header';
import { WhatsAppButton } from '@/components/whatsapp-button';
import { getPublicProducts } from '@/server/public-products';
import './globals.css';

export const metadata: Metadata = {
    metadataBase: new URL('https://rentatech.co'),
    title: { default: 'RENTA TECH · Equipos para eventos', template: '%s · RENTA TECH' },
    description: 'Renta de Meta Quest 2 y Meta Quest 3 para eventos y experiencias de realidad virtual.',
    icons: { icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }] },
    robots: { index: false, follow: false },
};

export default async function Layout({ children }: { children: React.ReactNode }) {
    const products = await getPublicProducts(); return <html lang="es"><body>
        <a className="skip" href="#contenido">Saltar al contenido</a>
        <SiteHeader products={products} />
        <main id="contenido">{children}</main>
        <footer className="footer"><div className="wrap footer-inner">
            <div><Link className="brand" href="/" aria-label="RENTA TECH, inicio"><Image src="/images/rentatech-logo.svg" alt="RENTA TECH" width={116} height={66}/></Link><p>Renta de tecnologia para eventos. Bogota, Colombia.</p></div>
            <nav className="footer-links" aria-label="Informacion">
                <Link href="/equipos">Equipos</Link>
                <Link href="/cotizar">Cotizar</Link>
                {/* <Link href="/politicas/privacidad">Privacidad</Link>
   <Link href="/creditos">Creditos de imagenes</Link> */}
                <Link href="/admin">Acceso equipo</Link>
            </nav>
        </div></footer>
        <WhatsAppButton />
        <Script src="https://www.googletagmanager.com/gtag/js?id=G-MWNJE326EW" strategy="afterInteractive" />
        <Script id="google-analytics" strategy="afterInteractive">{`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-MWNJE326EW');
        `}</Script>
        <Script id="microsoft-clarity" strategy="afterInteractive">{`
            (function(c,l,a,r,i,t,y){
                c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
                t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
                y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
            })(window, document, "clarity", "script", "z5hkz2pozt");
        `}</Script>
    </body></html>;
}
