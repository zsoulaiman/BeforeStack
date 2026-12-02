export default function StructuredData() {
  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "PiSales",
    "url": "https://pisales.cloud",
    "logo": "https://pisales.cloud/pisales.svg",
    "description": "AI-powered presales platform for cloud solution architects",
    "foundingDate": "2024",
    "sameAs": [
      "https://twitter.com/pisales",
      "https://linkedin.com/company/pisales",
      "https://github.com/pisales"
    ],
    "contactPoint": {
      "@type": "ContactPoint",
      "contactType": "sales",
      "email": "contact@pisales.cloud",
      "url": "https://cal.com/soulaimane-hgbko1/30min"
    }
  };

  const softwareApplicationSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "PiSales",
    "applicationCategory": "BusinessApplication",
    "operatingSystem": "Web",
    "offers": [
      {
        "@type": "Offer",
        "name": "Free",
        "price": "0",
        "priceCurrency": "USD",
        "description": "Get started with Diana AI - 10 requests/month, basic templates"
      },
      {
        "@type": "Offer",
        "name": "Enterprise",
        "price": "0",
        "priceCurrency": "USD",
        "priceSpecification": {
          "@type": "PriceSpecification",
          "price": "Contact for pricing"
        },
        "description": "Unlimited AI requests, full platform access, team collaboration, SSO"
      }
    ],
    "featureList": [
      "Multi-cloud architecture design (GCP, AWS, Azure, Alibaba)",
      "AI-powered requirements gathering with Diana",
      "Automated BOM estimation",
      "Visual drag-and-drop architecture designer",
      "Professional proposal generation",
      "Export to Terraform/Infrastructure-as-Code",
      "Team collaboration tools",
      "SSO and enterprise security"
    ],
    "screenshot": "https://pisales.cloud/Diana.png",
    "softwareVersion": "2.0",
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": "4.8",
      "ratingCount": "127",
      "bestRating": "5",
      "worstRating": "1"
    }
  };

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": "PiSales Cloud Presales Platform",
    "description": "AI-powered platform for designing cloud architectures, automating technical validation, and creating winning proposals",
    "brand": {
      "@type": "Brand",
      "name": "PiSales"
    },
    "category": "Cloud Software",
    "offers": {
      "@type": "AggregateOffer",
      "lowPrice": "0",
      "highPrice": "0",
      "priceCurrency": "USD",
      "offerCount": "2"
    },
    "additionalProperty": [
      {
        "@type": "PropertyValue",
        "name": "Supported Platforms",
        "value": "Google Cloud Platform (GCP), Amazon Web Services (AWS), Microsoft Azure, Alibaba Cloud"
      },
      {
        "@type": "PropertyValue",
        "name": "AI Assistant",
        "value": "Diana - Natural language cloud architecture design"
      },
      {
        "@type": "PropertyValue",
        "name": "Export Formats",
        "value": "PNG, SVG, PDF, Terraform, JSON"
      }
    ]
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "What is PiSales?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "PiSales is an AI-powered presales platform designed for cloud solution architects and sales engineers. It helps teams design cloud architectures across GCP, AWS, Azure, and Alibaba Cloud, generate accurate pricing, and create winning proposals faster."
        }
      },
      {
        "@type": "Question",
        "name": "Who is Diana?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Diana is PiSales' AI assistant specialized in cloud architecture design. She uses natural language processing to understand your requirements and automatically designs optimal cloud architectures with real-time cost estimates."
        }
      },
      {
        "@type": "Question",
        "name": "Which cloud platforms are supported?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "PiSales supports Google Cloud Platform (GCP), Amazon Web Services (AWS), Microsoft Azure, and Alibaba Cloud. You can design multi-cloud architectures combining services from different providers."
        }
      },
      {
        "@type": "Question",
        "name": "Is there a free tier?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes! PiSales offers a free tier that includes 10 AI conversations per month, unlimited architecture designs, and basic export formats. No credit card required to get started."
        }
      },
      {
        "@type": "Question",
        "name": "Can I export architectures to Terraform?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes, PiSales supports exporting your designed architectures to Terraform Infrastructure-as-Code format, making it easy to deploy your designs to your cloud environment."
        }
      }
    ]
  };

  const webSiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "PiSales",
    "url": "https://pisales.cloud",
    "potentialAction": {
      "@type": "SearchAction",
      "target": "https://pisales.cloud/diana?q={search_term_string}",
      "query-input": "required name=search_term_string"
    }
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApplicationSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webSiteSchema) }}
      />
    </>
  );
}
