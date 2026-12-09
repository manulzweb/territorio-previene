import { Result } from 'antd';

export default function FamiliaPage() {
  return (
    <Result
      status="info"
      title="Ficha de su hogar"
      subTitle="La ficha familiar (nivel de riesgo, qué hacer y consentimiento) se habilita cuando el servidor publique el contrato /familia/ficha."
    />
  );
}
