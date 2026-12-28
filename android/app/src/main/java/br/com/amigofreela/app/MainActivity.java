package br.com.amigofreela.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    // Se há uma janela aberta por cima da tela, fecha com o mesmo Esc do computador.
    private static final String FECHA_JANELA =
        "(function(){if(!document.querySelector('[role=dialog]'))return false;"
        + "document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return true})()";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Botão (ou gesto) de voltar: fecha a janela aberta ou volta uma tela do app. Na primeira, só minimiza.
        // Sem isto o Android fecha o app de qualquer tela.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView tela = getBridge() != null ? getBridge().getWebView() : null;
                if (tela == null) {
                    moveTaskToBack(true);
                    return;
                }
                tela.evaluateJavascript(FECHA_JANELA, fechou -> {
                    if ("true".equals(fechou)) return;
                    if (tela.canGoBack()) tela.goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }
}
