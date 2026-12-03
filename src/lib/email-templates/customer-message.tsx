import { Body, Container, Head, Heading, Html, Preview, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'
import { BRAND } from '@/lib/brand'

interface Props {
  subject?: string
  message?: string
}

const CustomerMessageEmail = ({ subject, message }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{subject ?? `Message from ${BRAND.name}`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>{BRAND.name}</Text>
        <Heading style={h1}>{subject ?? `Message from ${BRAND.name}`}</Heading>
        <Text style={text}>Hello,</Text>
        {(message ?? '').split('\n').map((line, i) => <Text key={i} style={text}>{line || '\u00a0'}</Text>)}
        <Text style={text}>Best regards,<br />{BRAND.name} Support Team</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: CustomerMessageEmail,
  subject: (data: Record<string, any>) => (typeof data['subject'] === 'string' && data['subject'].trim()) || `Message from ${BRAND.name}`,
  displayName: 'Message about an order',
  previewData: { subject: `Update on your ${BRAND.name} order FG-001234`, message: 'We are checking your payment and will update you shortly.' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Geist, Arial, sans-serif' }
const container = { padding: '24px 28px' }
const brand = { fontSize: '13px', fontWeight: 'bold' as const, color: '#2f5bd3', letterSpacing: '0.04em', margin: '0 0 12px' }
const h1 = { fontSize: '20px', fontWeight: 'bold' as const, color: '#1b2140', margin: '0 0 20px' }
const text = { fontSize: '14px', color: '#55575d', lineHeight: '1.5', margin: '0 0 12px' }
