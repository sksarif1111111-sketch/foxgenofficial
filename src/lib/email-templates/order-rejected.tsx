import { Body, Button, Container, Head, Heading, Html, Preview, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'
import { BRAND } from '@/lib/brand'

interface Props {
  orderNumber?: string
  reason?: string
}

const OrderRejectedEmail = ({ orderNumber, reason }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`Order cancellation notice for order #${orderNumber ?? ''}`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>{BRAND.name}</Text>
        <Heading style={h1}>Order cancellation notice</Heading>
        <Text style={text}>Hello,</Text>
        <Text style={text}>
          We are writing to let you know that your order #{orderNumber ?? '—'} has been cancelled.
        </Text>
        <Text style={text}>
          <strong>Reason:</strong> {reason ?? 'Your payment could not be confirmed.'}
        </Text>
        <Text style={text}>
          If you have already paid or believe this is an error, please reach out to our customer support with your UTR number or Order ID.
        </Text>
        <Button style={button} href="https://foxyaihub.com/shop?view=orders">
          View my orders
        </Button>
        <Text style={text}><br />Best regards,<br />{BRAND.name} Support Team</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: OrderRejectedEmail,
  subject: (data: Record<string, any>) => `Important: Order Cancellation Notice - Order #${data['orderNumber'] ?? ''}`,
  displayName: 'Order cancelled',
  previewData: { orderNumber: 'FG-001234', reason: 'The payment reference could not be found.' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Geist, Arial, sans-serif' }
const container = { padding: '24px 28px' }
const brand = { fontSize: '13px', fontWeight: 'bold' as const, color: '#2f5bd3', letterSpacing: '0.04em', margin: '0 0 12px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#1b2140', margin: '0 0 20px' }
const text = { fontSize: '14px', color: '#55575d', lineHeight: '1.5', margin: '0 0 14px' }
const button = { backgroundColor: '#2f5bd3', color: '#ffffff', fontSize: '14px', borderRadius: '8px', padding: '12px 20px', textDecoration: 'none', marginTop: '10px' }
