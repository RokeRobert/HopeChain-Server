// ==========================================
// CONFIGURACIÓN
// ==========================================
const baseUrl = 'http://localhost:5001';

const API_ONGS_LISTA = '/api/ongs'; 
const API_CATALOGOS = '/api/catalogos'; 
const API_REGISTRO_ONG = '/api/RegistroOng'; 

// ==========================================
// INICIALIZACIÓN
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    console.log("--> JS Cargado correctamente. Iniciando...");
    cargarListaONGs();   
    cargarCatalogos();   
    toggleModo(); // Estado inicial correcto
});

// ==========================================
// 1. LÓGICA DE INTERFAZ (UI)
// ==========================================

// Alternar entre "Unirme a existente" y "Crear Nueva"
window.toggleModo = function() {
    const radioSeleccionado = document.querySelector('input[name="modoOng"]:checked');
    if (!radioSeleccionado) return;

    const modo = radioSeleccionado.value;
    const bloqueExistente = document.getElementById('bloque-existente');
    const bloqueNueva = document.getElementById('bloque-nueva');

    if (modo === 'existente') {
        if(bloqueExistente) bloqueExistente.classList.remove('hidden');
        if(bloqueNueva) bloqueNueva.classList.add('hidden');
    } else {
        if(bloqueExistente) bloqueExistente.classList.add('hidden');
        if(bloqueNueva) bloqueNueva.classList.remove('hidden');
    }
};

// Mostrar input de "Otro Sector"
window.verificarSector = function(elementoSelect) {
    const divOtro = document.getElementById('divSectorOtro');
    const inputOtro = document.getElementById('oSectorOtroInput');

    if (elementoSelect.value === 'otro') {
        divOtro.style.display = 'block'; 
        inputOtro.focus();
    } else {
        divOtro.style.display = 'none';  
        inputOtro.value = '';            
    }
};

// ==========================================
// 2. CARGA DE DATOS
// ==========================================
async function cargarListaONGs() {
    try {
        const res = await fetch(baseUrl + API_ONGS_LISTA);
        if(!res.ok) {
            console.warn("No se pudo cargar la lista de ONGs");
            return; 
        }
        
        const ongs = await res.json();
        const select = document.getElementById('selectOngExistente');
        
        if(select) {
            select.innerHTML = '<option value="">Seleccione su organización...</option>';
            
            if(ongs && ongs.length > 0) {
                ongs.forEach(ong => {
                    const opt = document.createElement('option');
                    opt.value = ong.id; 
                    opt.textContent = ong.nombre;
                    select.appendChild(opt);
                });
            }
        }
    } catch (e) { console.error("Error cargando ONGs", e); }
}

async function cargarCatalogos() {
    try {
        const res = await fetch(baseUrl + API_CATALOGOS);
        if(!res.ok) {
            console.warn("No se pudieron cargar los catálogos");
            return;
        }

        const data = await res.json();

        // 1. Sectores
        const selectSector = document.getElementById('oSector');
        if(selectSector) {
            selectSector.innerHTML = '<option value="">Selecciona el sector...</option>';
            if (data.sectores) {
                data.sectores.forEach(s => {
                    const opt = document.createElement('option');
                    opt.value = s.id; opt.textContent = s.nombre; 
                    selectSector.appendChild(opt);
                });
                // Opción Extra Manual
                const optOtro = document.createElement('option');
                optOtro.value = "otro"; optOtro.textContent = "Otro (Especificar)";
                selectSector.appendChild(optOtro);
            }
        }

        // 2. Países
        const selectPais = document.getElementById('oPais');
        if(selectPais) {
            selectPais.innerHTML = '<option value="">Selecciona el país...</option>';
            if (data.paises) {
                // Ordenar alfabéticamente
                data.paises.sort((a, b) => a.nombre.localeCompare(b.nombre));
                
                data.paises.forEach(p => {
                    const opt = document.createElement('option');
                    opt.value = p.id; opt.textContent = p.nombre;
                    selectPais.appendChild(opt);
                });
            }
        }
    } catch (e) { console.error("Error cargando catálogos", e); }
}

// ==========================================
// 3. ENVÍO DEL FORMULARIO (FUNCIÓN MANUAL)
// ==========================================
window.enviarFormularioManual = async function() {
    console.log("--> Iniciando envío manual..."); 

    const btn = document.querySelector('.btn-registrar');
    const errorMsg = document.getElementById('mensajeError');
    const modoRadio = document.querySelector('input[name="modoOng"]:checked');
    const modo = modoRadio ? modoRadio.value : 'existente';

    // VALIDACIONES BÁSICAS
    const nombre = document.getElementById('uNombre').value;
    const pass = document.getElementById('uPass').value;
    const confirm = document.getElementById('uPassConfirm').value;

    if(!nombre || !pass) {
        alert("Por favor completa tus datos personales.");
        return;
    }
    
    if (pass !== confirm) {
        alert("Las contraseñas no coinciden");
        return;
    }

    if (modo === 'existente') {
        const selectExistente = document.getElementById('selectOngExistente');
        if (!selectExistente.value) {
            alert("Por favor selecciona una organización.");
            return;
        }
    }

    // Bloquear botón
    if(btn) {
        btn.disabled = true;
        btn.textContent = "Procesando...";
    }
    if(errorMsg) errorMsg.style.display = 'none';

    try {
        const formData = new FormData();

        // -- Datos Usuario --
        formData.append('uNombre', document.getElementById('uNombre').value);
        formData.append('uApellidoPaterno', document.getElementById('uApellidoPaterno').value);
        formData.append('uApellidoMaterno', document.getElementById('uApellidoMaterno').value); 
        formData.append('uCorreo', document.getElementById('uCorreo').value);
        formData.append('uPass', pass);
        formData.append('modo', modo);

        if (modo === 'existente') {
            formData.append('ongId', document.getElementById('selectOngExistente').value);
        } 
        else {
            // -- Datos Nueva ONG --
            formData.append('oNombre', document.getElementById('oNombre').value);
            formData.append('oDesc', document.getElementById('oDesc').value);
            formData.append('oRFC', document.getElementById('oRFC').value);
            formData.append('oWeb', document.getElementById('oWeb').value);
            
            // Lógica Sector (Texto o ID)
            const selectSector = document.getElementById('oSector');
            const inputOtro = document.getElementById('oSectorOtroInput');
            
            // Si es 'otro', mandamos el texto. Si no, el ID.
            let sectorFinal = (selectSector.value === 'otro') ? inputOtro.value : selectSector.value;
            formData.append('oSector', sectorFinal); 

            formData.append('oPais', document.getElementById('oPais').value);
            
            // Contacto
            formData.append('cNombre', document.getElementById('cNombre').value);
            formData.append('cTel', document.getElementById('cTel').value);
            formData.append('cCorreo', document.getElementById('cCorreo').value);

            // Archivos
            const fileLogoInput = document.getElementById('fileLogo');
            const fileCompInput = document.getElementById('fileComprobante');

            if (fileLogoInput && fileLogoInput.files[0]) {
                formData.append('fileLogo', fileLogoInput.files[0]);
            }
            if (fileCompInput && fileCompInput.files[0]) {
                formData.append('fileComprobante', fileCompInput.files[0]);
            }
        }

        console.log("Enviando datos a:", baseUrl + API_REGISTRO_ONG);

        const response = await fetch(baseUrl + API_REGISTRO_ONG, {
            method: 'POST',
            body: formData 
        });

        let result;
        try { 
            result = await response.json(); 
        } catch(e) { 
            result = { message: "Error de conexión o respuesta no válida" }; 
        }

        if (!response.ok) {
            throw new Error(result.message || "Error desconocido en el servidor");
        }

        alert("¡Registro completado! " + (modo === 'nueva' ? "Tu ONG está pendiente de validación." : "Bienvenido al equipo."));
        window.location.href = "login.html"; // Redirigir al login

    } catch (error) {
        console.error(error);
        if(errorMsg) {
            errorMsg.textContent = "Error: " + error.message;
            errorMsg.style.display = 'block';
        } else {
            alert("Error: " + error.message);
        }
    } finally {
        if(btn) {
            btn.disabled = false;
            btn.textContent = "Finalizar Registro";
        }
    }
};