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
    <Preview>{`Your order ${orderNumber ?? ''} was cancelled`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>{BRAND.name}</Text>
        <Heading style={h1}>Your order was cancelled</Heading>
        <Text style={text}>
          <strong>Order ID:</strong> #{orderNumber ?? '—'}
        </Text>
        <Text style={text}>
          <strong>Reason:</strong> {reason ?? 'Your payment could not be confirmed.'}
        </Text>
        <Text style={text}>
          If you have any questions, please contact our support team and include your order ID.
        </Text>
        <Button style={button} href="https://foxyaihub.com/shop?view=orders">
          View my orders
        </Button>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: OrderRejectedEmail,
  subject: (data: Record<string, any>) => `Your ${BRAND.name} order ${data['orderNumber'] ?? ''} was cancelled`.replace(/\s+/g, ' ').trim(),
  displayName: 'Order cancelled',
  previewData: { orderNumber: 'FG-001234', reason: 'The payment reference could not be found.' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Geist, Arial, sans-serif' }
const container = { padding: '24px 28px' }
const brand = { fontSize: '13px', fontWeight: 'bold' as const, color: '#2f5bd3', letterSpacing: '0.04em', margin: '0 0 12px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#1b2140', margin: '0 0 20px' }
const text = { fontSize: '14px', color: '#55575d', lineHeight: '1.5', margin: '0 0 14px' }
const button = { backgroundColor: '#2f5bd3', color: '#ffffff', fontSize: '14px', borderRadius: '8px', padding: '12px 20px', textDecoration: 'none', marginTop: '10px' }
