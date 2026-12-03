import { Body, Button, Container, Head, Heading, Html, Preview, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'
import { BRAND } from '@/lib/brand'

interface Props {
  orderNumber?: string
  productName?: string
  credentials?: string
  /** Operator-written text that replaces the standard introduction. */
  customBody?: string
  subject?: string
}

const lines = (value: string) => value.split('\n').map((line, i) => (
  <Text key={i} style={mono}>{line || '\u00a0'}</Text>
))

const OrderDeliveredEmail = ({ orderNumber, productName, credentials, customBody }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`Your order ${orderNumber ? `#${orderNumber} ` : ''}is ready`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>{BRAND.name}</Text>
        <Heading style={h1}>Your order is ready</Heading>
        <Text style={text}>Hello,</Text>
        <Text style={text}>
          {customBody?.trim() || `Thank you for your purchase with ${BRAND.name}! Your order has been approved and your credentials are ready.`}
        </Text>
        <Text style={text}><strong>Order ID:</strong> #{orderNumber ?? '—'}</Text>
        {productName ? <Text style={text}><strong>Product:</strong> {productName}</Text> : null}
        <Text style={label}>Delivery details / credentials</Text>
        <Section style={box}>{lines(credentials?.trim() || 'Your details are available under "My Orders" in your account.')}</Section>
        <Text style={text}>
          You can also log in to your account at foxyaihub.com anytime to view your order history and credentials under "My Orders".
        </Text>
        <Button style={button} href="https://foxyaihub.com/shop?view=orders">View my orders</Button>
        <Text style={sign}>Best regards,<br />{BRAND.name} Support Team</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: OrderDeliveredEmail,
  subject: (data: Record<string, any>) =>
    (typeof data['subject'] === 'string' && data['subject'].trim()) || `Your ${BRAND.name} Order Is Ready! - Order #${data['orderNumber'] ?? ''}`,
  displayName: 'Order delivered',
  previewData: { orderNumber: 'FG-001234', productName: 'Example plan x1', credentials: 'Account email: buyer@example.com\nPassword: example-password\nNotes: Change the password after first sign-in.' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Geist, Arial, sans-serif' }
const container = { padding: '24px 28px' }
const brand = { fontSize: '13px', fontWeight: 'bold' as const, color: '#2f5bd3', letterSpacing: '0.04em', margin: '0 0 12px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#1b2140', margin: '0 0 20px' }
const text = { fontSize: '14px', color: '#55575d', lineHeight: '1.5', margin: '0 0 14px' }
const label = { fontSize: '12px', fontWeight: 'bold' as const, color: '#1b2140', letterSpacing: '0.04em', textTransform: 'uppercase' as const, margin: '20px 0 8px' }
const box = { backgroundColor: '#f3f5fb', border: '1px solid #dfe4f2', borderRadius: '8px', padding: '14px 16px', margin: '0 0 18px' }
const mono = { fontFamily: 'Menlo, Consolas, monospace', fontSize: '13px', color: '#1b2140', lineHeight: '1.5', margin: '0', wordBreak: 'break-word' as const }
const button = { backgroundColor: '#2f5bd3', color: '#ffffff', fontSize: '14px', borderRadius: '8px', padding: '12px 20px', textDecoration: 'none' }
const sign = { fontSize: '14px', color: '#55575d', lineHeight: '1.5', margin: '22px 0 0' }
